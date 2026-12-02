import { randomUUID } from "node:crypto";

import type { MailThreadStatus, Prisma } from "@prisma/client";
import { z } from "zod";

import { INBOX } from "@/config/ops";
import { detectDocumentType, MAX_DOCUMENT_BYTES } from "@/domain/documents/file-type";
import {
  baseSubject,
  isSpam,
  newMessageId,
  normaliseEmail,
  ourMailbox,
  parseBrevoInbound,
  quoted,
  replySubject,
  validLocalPart,
  type InboundAttachment,
  type InboundEmail,
} from "@/domain/inbox/inbox";
import { formatDateTime } from "@/domain/time/manila";
import { emailOwners } from "@/server/agents/notify";
import { asSystem, db } from "@/server/db";
import { isUuid } from "@/server/db-errors";
import { storage } from "@/server/documents/storage";
import { scanUpload } from "@/server/documents/virus-scan";
import { env } from "@/server/env";
import { NotFoundError, ValidationError } from "@/server/errors";
import { deliver, type OutgoingMail } from "@/server/mail/transport";
import { reportError } from "@/server/monitoring/report-error";
import type { PlatformActor } from "@/server/platform/auth";
import { assertPlatformCan, logStaffView, writeStaffLog } from "@/server/platform/staff-log";
import type { RequestMeta } from "@/server/request-meta";
import { parseInput } from "@/server/validation";

/**
 * The console inbox: every email to an @propfolioph.com address arrives here (from Brevo's
 * inbound parsing), joins its conversation, and is linked to the lead or customer account it's
 * from. Staff reply and write new emails from the console; they go out through Brevo.
 * Only plain text is kept and shown: nothing in an email can run in the console.
 */

const domain = () => INBOX.domain;
const DAY = 86_400_000;

// ─── Incoming ──────────────────────────────────────────────────────────────────────────

export type AttachmentFetcher = (downloadToken: string) => Promise<Uint8Array | null>;

/** Brevo keeps the attachment; Propfolio fetches it with the Brevo API key. */
export const fetchBrevoAttachment: AttachmentFetcher = async (token) => {
  const key = env().BREVO_API_KEY;
  if (!key) return null;
  const r = await fetch(
    `https://api.brevo.com/v3/inbound/attachments/${encodeURIComponent(token)}`,
    { headers: { "api-key": key }, signal: AbortSignal.timeout(20_000) },
  );
  if (!r.ok) return null;
  return new Uint8Array(await r.arrayBuffer());
};

/** Brevo's webhook body. Returns how many emails were added (duplicates are skipped). */
export async function receiveInbound(
  body: unknown,
  now = new Date(),
  fetchAttachment: AttachmentFetcher = fetchBrevoAttachment,
): Promise<number> {
  let added = 0;
  for (const email of parseBrevoInbound(body)) {
    try {
      if (await receiveOne(email, now, fetchAttachment)) added += 1;
    } catch (err) {
      reportError(err, "inbox-receive");
    }
  }
  return added;
}

async function receiveOne(
  email: InboundEmail,
  now: Date,
  fetchAttachment: AttachmentFetcher,
): Promise<boolean> {
  // Never take in our own copy notifications or mail from our own sending address (no loops).
  const ourSender = normaliseEmail(/<([^>]+)>/.exec(env().MAIL_FROM)?.[1] ?? env().MAIL_FROM);
  if (email.isOurCopy || email.fromEmail === ourSender) return false;
  if (email.externalId) {
    const seen = await asSystem(() =>
      db.mailMessage.findUnique({ where: { externalId: email.externalId! } }),
    );
    if (seen) return false;
  }
  if (email.messageId) {
    const seen = await asSystem(() =>
      db.mailMessage.findUnique({ where: { messageId: email.messageId! } }),
    );
    if (seen) return false;
  }

  const contact = email.replyTo ?? email.fromEmail;
  const mailbox = ourMailbox([...email.to, ...email.cc], domain());
  const spam = isSpam(email.spamScore, INBOX.spamScore);
  const sentAt = email.sentAt && email.sentAt <= now ? email.sentAt : now;
  const links = await linksFor(contact);

  const { thread, message } = await asSystem(() =>
    db.$transaction(async (tx) => {
      const existing = await findThread(tx, email, contact, now);
      const thread = existing
        ? await tx.mailThread.update({
            where: { id: existing.id },
            data: {
              lastMessageAt: sentAt > existing.lastMessageAt ? sentAt : existing.lastMessageAt,
              unread: true,
              // A reply reopens a finished conversation; spam stays spam.
              status: existing.status === "SPAM" ? "SPAM" : spam ? "SPAM" : "OPEN",
              leadId: existing.leadId ?? links.leadId,
              accountId: existing.accountId ?? links.accountId,
            },
          })
        : await tx.mailThread.create({
            data: {
              subject: email.subject,
              mailbox,
              contactEmail: contact,
              contactName: email.fromName,
              status: spam ? "SPAM" : "OPEN",
              leadId: links.leadId,
              accountId: links.accountId,
              lastMessageAt: sentAt,
              createdAt: now,
            },
          });
      const message = await tx.mailMessage.create({
        data: {
          threadId: thread.id,
          direction: "IN",
          messageId: email.messageId,
          inReplyTo: email.inReplyTo,
          fromEmail: email.fromEmail,
          fromName: email.fromName,
          toEmails: email.to,
          ccEmails: email.cc,
          subject: email.subject,
          text: email.text,
          spamScore: email.spamScore,
          externalId: email.externalId,
          sentAt,
        },
      });
      if (thread.leadId && !spam) {
        await tx.leadActivity.create({
          data: {
            leadId: thread.leadId,
            kind: "EMAIL",
            text: `Email received: ${email.subject}`.slice(0, 500),
            actorName: "Inbox",
            createdAt: now,
          },
        });
        await tx.lead.update({ where: { id: thread.leadId }, data: { lastActivityAt: now } });
      }
      return { thread, message };
    }),
  );

  for (const a of email.attachments) {
    await keepAttachment(message.id, a, fetchAttachment);
  }
  if (!spam && INBOX.copyToOwners) await copyToOwners(email, mailbox, thread.id);
  return true;
}

/** Same conversation: a reply to one of its emails, or the same subject from the same person lately. */
async function findThread(
  tx: Prisma.TransactionClient,
  email: InboundEmail,
  contact: string,
  now: Date,
) {
  const ids = [email.inReplyTo, ...email.references].filter((x): x is string => !!x);
  if (ids.length > 0) {
    const m = await tx.mailMessage.findFirst({
      where: { messageId: { in: ids } },
      include: { thread: true },
      orderBy: { sentAt: "desc" },
    });
    if (m) return m.thread;
  }
  const recent = await tx.mailThread.findMany({
    where: {
      contactEmail: contact,
      lastMessageAt: { gte: new Date(now.getTime() - INBOX.threadWindowDays * DAY) },
    },
    orderBy: { lastMessageAt: "desc" },
    take: 20,
  });
  const base = baseSubject(email.subject);
  return recent.find((t) => baseSubject(t.subject) === base) ?? null;
}

/** The lead with this email, and the customer account they belong to (as its Owner or a member). */
async function linksFor(contact: string) {
  return asSystem(async () => {
    const lead = await db.lead.findFirst({
      where: { email: { equals: contact, mode: "insensitive" } },
      select: { id: true, accountId: true },
    });
    const user = await db.user.findFirst({
      where: { email: { equals: contact, mode: "insensitive" } },
      select: {
        memberships: { select: { accountId: true }, take: 1, orderBy: { createdAt: "asc" } },
      },
    });
    return {
      leadId: lead?.id ?? null,
      accountId: lead?.accountId ?? user?.memberships[0]?.accountId ?? null,
    };
  });
}

async function keepAttachment(
  messageId: string,
  a: InboundAttachment,
  fetchAttachment: AttachmentFetcher,
) {
  const base = { messageId, fileName: a.name, contentType: a.contentType, sizeBytes: a.size };
  const keepNot = (notKept: string) =>
    asSystem(() => db.mailAttachment.create({ data: { ...base, notKept } }));
  const limit = Math.min(INBOX.maxAttachmentBytes, MAX_DOCUMENT_BYTES);
  if (a.size > limit) return keepNot("Larger than 20 MB, so it wasn't kept.");
  if (!a.downloadToken) return keepNot("Brevo didn't pass the file on.");
  let bytes: Uint8Array | null = null;
  try {
    bytes = await fetchAttachment(a.downloadToken);
  } catch {
    bytes = null;
  }
  if (!bytes) return keepNot("The file couldn't be fetched from Brevo. Open it in Brevo's logs.");
  const ext = detectDocumentType(bytes);
  if (!ext || bytes.length > limit) {
    return keepNot("Only PDF, JPG, PNG or Word files are kept.");
  }
  const scan = await scanUpload(bytes).catch(() => ({ clean: false as const, virus: "unchecked" }));
  if (!scan.clean) return keepNot("It may contain a virus, so it wasn't kept.");
  const key = randomUUID();
  await storage().put(key, bytes, a.contentType);
  await asSystem(() =>
    db.mailAttachment.create({ data: { ...base, sizeBytes: bytes!.length, storageKey: key } }),
  );
}

/** A copy to Platform Owners: a backup outside Propfolio and a nudge to look. */
async function copyToOwners(email: InboundEmail, mailbox: string, threadId: string) {
  const owners = await asSystem(() =>
    db.platformAdmin.count({ where: { role: "PLATFORM_OWNER", isActive: true } }),
  );
  if (owners === 0) return;
  await emailOwners(
    `[Inbox] ${email.subject}`.slice(0, 200),
    `From: ${email.fromName ? `${email.fromName} <${email.fromEmail}>` : email.fromEmail}\nTo: ${mailbox}\n\n${email.text.slice(0, 5000)}${email.text.length > 5000 ? "\n\n[…]" : ""}\n\nReply in the console (replies to this copy don't reach them):`,
    `/platform/inbox/${threadId}`,
    { "X-Propfolio-Inbox": "copy" },
  );
}

// ─── The console ───────────────────────────────────────────────────────────────────────

export const INBOX_VIEWS = ["OPEN", "DONE", "SPAM"] as const;

export async function listThreads(
  actor: PlatformActor,
  filters: { status?: MailThreadStatus; q?: string } = {},
) {
  assertPlatformCan(actor, "inbox.view");
  const q = filters.q?.trim().slice(0, 100);
  return asSystem(() =>
    db.mailThread.findMany({
      where: {
        status: filters.status ?? "OPEN",
        ...(q
          ? {
              OR: [
                { subject: { contains: q, mode: "insensitive" } },
                { contactEmail: { contains: q, mode: "insensitive" } },
                { contactName: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { lastMessageAt: "desc" },
      take: 200,
      include: {
        messages: { orderBy: { sentAt: "desc" }, take: 1, select: { text: true, direction: true } },
      },
    }),
  );
}

export async function unreadThreadCount(): Promise<number> {
  return asSystem(() => db.mailThread.count({ where: { status: "OPEN", unread: true } }));
}

/** One conversation. Opening it marks it read and is recorded in the staff log. */
export async function getThread(actor: PlatformActor, id: string, meta: RequestMeta | null) {
  assertPlatformCan(actor, "inbox.view");
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that email.");
  const thread = await asSystem(() =>
    db.mailThread.findUnique({
      where: { id },
      include: {
        messages: { orderBy: { sentAt: "asc" }, include: { attachments: true } },
      },
    }),
  );
  if (!thread) throw new NotFoundError("We couldn't find that email.");
  const [lead, account] = await asSystem(() =>
    Promise.all([
      thread.leadId
        ? db.lead.findUnique({
            where: { id: thread.leadId },
            select: { id: true, name: true, stage: true },
          })
        : null,
      thread.accountId
        ? db.account.findUnique({
            where: { id: thread.accountId },
            select: { id: true, name: true },
          })
        : null,
    ]),
  );
  if (thread.unread) {
    await asSystem(() => db.mailThread.update({ where: { id }, data: { unread: false } }));
  }
  await logStaffView(
    actor,
    "inbox.thread_viewed",
    { entityType: "MailThread", entityId: id },
    meta,
  );
  return { thread, lead, account };
}

const replySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write your reply.")
    .max(20_000, "Keep it under 20,000 characters."),
});

const composeSchema = z.object({
  to: z.string().trim().toLowerCase().email("Enter their email address.").max(254),
  subject: z
    .string()
    .trim()
    .min(1, "Add a subject.")
    .max(200, "Keep the subject under 200 characters."),
  body: z
    .string()
    .trim()
    .min(1, "Write your email.")
    .max(20_000, "Keep it under 20,000 characters."),
  from: z.string().trim().toLowerCase(),
  leadId: z.string().optional(),
});
export type ComposeInput = z.input<typeof composeSchema>;

function fromLine(mailbox: string, staffName: string) {
  const local = mailbox.split("@")[0]!;
  const preset = INBOX.sendAs.find((s) => s.address === local);
  return `"${(preset ? `${staffName} at ${preset.name}` : `${staffName} from Propfolio`).replace(/"/g, "")}" <${mailbox}>`;
}

function htmlOf(text: string) {
  const esc = text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:22px;white-space:pre-wrap">${esc}</div>`;
}

/** Reply in a conversation, from the address they wrote to. */
export async function replyToThread(
  actor: PlatformActor,
  id: string,
  input: unknown,
  meta: RequestMeta,
  now = new Date(),
  send: (m: OutgoingMail) => Promise<void> = (m) => deliver(m),
) {
  assertPlatformCan(actor, "inbox.manage");
  const { body } = parseInput(replySchema, input);
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that email.");
  const thread = await asSystem(() =>
    db.mailThread.findUnique({
      where: { id },
      include: { messages: { orderBy: { sentAt: "asc" } } },
    }),
  );
  if (!thread) throw new NotFoundError("We couldn't find that email.");
  const last =
    [...thread.messages].reverse().find((m) => m.direction === "IN") ?? thread.messages.at(-1);
  const ids = thread.messages.map((m) => m.messageId).filter((x): x is string => !!x);
  const subject = replySubject(last?.subject ?? thread.subject);
  const text = last
    ? quoted(body, {
        fromEmail: last.fromEmail,
        sentAt: formatDateTime(last.sentAt),
        text: last.text,
      })
    : body;
  return sendAndRecord(actor, meta, now, send, {
    threadId: thread.id,
    leadId: thread.leadId,
    mailbox: thread.mailbox,
    to: thread.contactEmail,
    subject,
    text,
    inReplyTo: last?.messageId ?? undefined,
    references: ids.slice(-20),
  });
}

/** A new email to someone (e.g. a lead), from one of the preset addresses. */
export async function composeEmail(
  actor: PlatformActor,
  input: unknown,
  meta: RequestMeta,
  now = new Date(),
  send: (m: OutgoingMail) => Promise<void> = (m) => deliver(m),
) {
  assertPlatformCan(actor, "inbox.manage");
  const data = parseInput(composeSchema, input);
  if (!INBOX.sendAs.some((s) => s.address === data.from) || !validLocalPart(data.from)) {
    throw new ValidationError("Choose who it's from.", { from: "Choose who it's from." });
  }
  const mailbox = `${data.from}@${domain()}`;
  if (data.to.endsWith(`@${domain()}`)) {
    throw new ValidationError("That's one of our own addresses.", { to: "Use their address." });
  }
  const links = await linksFor(data.to);
  const leadId = data.leadId && isUuid(data.leadId) ? data.leadId : links.leadId;
  const thread = await asSystem(() =>
    db.mailThread.create({
      data: {
        subject: data.subject,
        mailbox,
        contactEmail: data.to,
        status: "OPEN",
        unread: false,
        leadId,
        accountId: links.accountId,
        lastMessageAt: now,
        createdAt: now,
      },
    }),
  );
  await sendAndRecord(actor, meta, now, send, {
    threadId: thread.id,
    leadId,
    mailbox,
    to: data.to,
    subject: data.subject,
    text: data.body,
  });
  return thread;
}

async function sendAndRecord(
  actor: PlatformActor,
  meta: RequestMeta,
  now: Date,
  send: (m: OutgoingMail) => Promise<void>,
  m: {
    threadId: string;
    leadId: string | null;
    mailbox: string;
    to: string;
    subject: string;
    text: string;
    inReplyTo?: string;
    references?: string[];
  },
) {
  const id = randomUUID();
  const messageId = newMessageId(id, domain());
  // Sent first: if Brevo refuses it, nothing is recorded as sent.
  await send({
    to: [m.to],
    from: fromLine(m.mailbox, actor.name),
    replyTo: m.mailbox,
    subject: m.subject,
    text: m.text,
    html: htmlOf(m.text),
    messageId,
    ...(m.inReplyTo ? { inReplyTo: m.inReplyTo } : {}),
    ...(m.references?.length ? { references: m.references } : {}),
  });
  await asSystem(() =>
    db.$transaction(async (tx) => {
      await tx.mailMessage.create({
        data: {
          id,
          threadId: m.threadId,
          direction: "OUT",
          messageId,
          inReplyTo: m.inReplyTo ?? null,
          fromEmail: m.mailbox,
          fromName: actor.name,
          toEmails: [m.to],
          ccEmails: [],
          subject: m.subject,
          text: m.text,
          sentById: actor.id,
          sentByName: actor.name,
          sentAt: now,
        },
      });
      await tx.mailThread.update({
        where: { id: m.threadId },
        data: { lastMessageAt: now, unread: false, status: "OPEN" },
      });
      if (m.leadId) {
        await tx.leadActivity.create({
          data: {
            leadId: m.leadId,
            kind: "EMAIL",
            text: `Email sent: ${m.subject}`.slice(0, 500),
            actorId: actor.id,
            actorName: actor.name,
            createdAt: now,
          },
        });
        await tx.lead.update({ where: { id: m.leadId }, data: { lastActivityAt: now } });
      }
      await writeStaffLog(
        {
          actor,
          kind: "CHANGE",
          action: "inbox.email_sent",
          entityType: "MailThread",
          entityId: m.threadId,
          meta,
        },
        tx,
      );
    }),
  );
  return { messageId };
}

const STATUS_ACTION: Record<MailThreadStatus, string> = {
  OPEN: "inbox.reopened",
  DONE: "inbox.marked_done",
  SPAM: "inbox.marked_spam",
};

export async function setThreadStatus(
  actor: PlatformActor,
  id: string,
  status: MailThreadStatus,
  meta: RequestMeta,
) {
  assertPlatformCan(actor, "inbox.manage");
  if (!isUuid(id) || !(status in STATUS_ACTION))
    throw new NotFoundError("We couldn't find that email.");
  await asSystem(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.mailThread.updateMany({ where: { id }, data: { status } });
      if (count !== 1) throw new NotFoundError("We couldn't find that email.");
      await writeStaffLog(
        {
          actor,
          kind: "CHANGE",
          action: STATUS_ACTION[status],
          entityType: "MailThread",
          entityId: id,
          meta,
        },
        tx,
      );
    }),
  );
}

/** Add the sender to the pipeline as a new lead ("Emailed us") and link the conversation. */
export async function addSenderAsLead(
  actor: PlatformActor,
  id: string,
  meta: RequestMeta,
  now = new Date(),
) {
  assertPlatformCan(actor, "pipeline.manage");
  assertPlatformCan(actor, "inbox.manage");
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that email.");
  const thread = await asSystem(() => db.mailThread.findUnique({ where: { id } }));
  if (!thread) throw new NotFoundError("We couldn't find that email.");
  if (thread.leadId) throw new ValidationError("This conversation is already linked to a lead.");
  const { createLead } = await import("@/server/pipeline/service");
  const lead = await createLead(
    actor,
    {
      name: thread.contactName || thread.contactEmail.split("@")[0],
      email: thread.contactEmail,
      type: "LESSOR",
      source: "EMAIL",
      notes: `First email: ${thread.subject}`,
    },
    meta,
    now,
  );
  await asSystem(() =>
    db.mailThread.updateMany({
      where: { contactEmail: thread.contactEmail, leadId: null },
      data: { leadId: lead.id },
    }),
  );
  return lead;
}

/** A 5-minute link to an attachment, for staff who can read the inbox. */
export async function attachmentLink(
  actor: PlatformActor,
  attachmentId: string,
  meta: RequestMeta,
  now = new Date(),
) {
  assertPlatformCan(actor, "inbox.view");
  if (!isUuid(attachmentId)) throw new NotFoundError("We couldn't find that file.");
  const a = await asSystem(() => db.mailAttachment.findUnique({ where: { id: attachmentId } }));
  if (!a?.storageKey) throw new NotFoundError("This file wasn't kept.");
  await logStaffView(
    actor,
    "inbox.attachment_downloaded",
    { entityType: "MailAttachment", entityId: a.id },
    meta,
  );
  return storage().signedUrl(
    { key: a.storageKey, contentType: a.contentType, fileName: a.fileName },
    now,
  );
}

/** Daily: conversations quiet for longer than the retention period are deleted, with their files. */
export async function purgeOldMail(now = new Date()): Promise<number> {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - INBOX.retentionMonths);
  const old = await asSystem(() =>
    db.mailThread.findMany({
      where: { lastMessageAt: { lt: cutoff } },
      select: { id: true, messages: { select: { attachments: { select: { storageKey: true } } } } },
      take: 500,
    }),
  );
  for (const t of old) {
    for (const m of t.messages) {
      for (const a of m.attachments) if (a.storageKey) await storage().remove(a.storageKey);
    }
  }
  if (old.length === 0) return 0;
  const { count } = await asSystem(() =>
    db.mailThread.deleteMany({ where: { id: { in: old.map((t) => t.id) } } }),
  );
  return count;
}
