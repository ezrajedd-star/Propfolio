/**
 * The console inbox's rules. Pure: no I/O. Reading Brevo's inbound-email webhook, which of our
 * addresses an email was for, subjects for threading and replies, and spam.
 *
 * Brevo posts `{ items: [ … ] }`, one item per email, with PascalCase fields (Uuid, MessageId,
 * InReplyTo, From {Name, Address}, To, Cc, ReplyTo, Subject, RawTextBody, RawHtmlBody,
 * ExtractedMarkdownMessage, SentAtDate, SpamScore, Attachments {Name, ContentType,
 * ContentLength, DownloadToken}, Headers). The reader is tolerant: camelCase also works, and a
 * missing field never breaks the rest.
 */

export interface InboundAttachment {
  name: string;
  contentType: string;
  size: number;
  downloadToken: string | null;
}

export interface InboundEmail {
  externalId: string | null;
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  fromEmail: string;
  fromName: string | null;
  replyTo: string | null;
  to: string[];
  cc: string[];
  subject: string;
  text: string;
  sentAt: Date | null;
  spamScore: number | null;
  attachments: InboundAttachment[];
  /** Our own copy notifications must never come back in (no mail loops). */
  isOurCopy: boolean;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : null;

/** A field by its PascalCase or camelCase name. */
function field(o: Obj, name: string): unknown {
  return o[name] ?? o[name.charAt(0).toLowerCase() + name.slice(1)];
}

const str = (v: unknown, max = 1000): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

export function normaliseEmail(v: string | null | undefined): string | null {
  const e = v?.trim().toLowerCase().replace(/^<|>$/g, "");
  return e && EMAIL.test(e) && e.length <= 254 ? e : null;
}

/** `{ Name, Address }`, a plain address, or "Name <address>". */
function person(v: unknown): { email: string; name: string | null } | null {
  const o = obj(v);
  if (o) {
    const email = normaliseEmail(str(field(o, "Address")) ?? str(field(o, "Email")));
    return email ? { email, name: str(field(o, "Name"), 200) } : null;
  }
  const s = str(v, 400);
  if (!s) return null;
  const m = /^(.*)<([^>]+)>\s*$/.exec(s);
  const email = normaliseEmail(m ? m[2] : s);
  return email ? { email, name: m?.[1]?.trim().replace(/^"|"$/g, "") || null } : null;
}

function people(v: unknown): string[] {
  const list = Array.isArray(v) ? v : v ? [v] : [];
  return [
    ...new Set(
      list
        .map(person)
        .filter((p): p is { email: string; name: string | null } => !!p)
        .map((p) => p.email),
    ),
  ];
}

/** Message-IDs from a header value: "<a@x> <b@y>". */
export function messageIds(v: unknown): string[] {
  const s = typeof v === "string" ? v : Array.isArray(v) ? v.join(" ") : "";
  return (s.match(/<[^<>\s]+>/g) ?? []).slice(0, 50);
}

/** A Message-ID always in angle brackets, so ours and theirs compare equal. */
function bracketed(id: string | null): string | null {
  return id ? `<${id.replace(/^<|>$/g, "")}>` : null;
}

/** Text from HTML, for emails with no plain-text part. Never rendered as HTML. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const MAX_TEXT = 100_000;

export function parseBrevoInbound(body: unknown): InboundEmail[] {
  const items = obj(body) ? field(obj(body)!, "Items") : null;
  if (!Array.isArray(items)) return [];
  const out: InboundEmail[] = [];
  for (const raw of items.slice(0, 50)) {
    const o = obj(raw);
    if (!o) continue;
    const from = person(field(o, "From"));
    if (!from) continue;
    const headers = obj(field(o, "Headers")) ?? {};
    const header = (name: string) =>
      Object.entries(headers).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];
    const uuid = field(o, "Uuid");
    const text =
      str(field(o, "RawTextBody"), MAX_TEXT) ??
      str(field(o, "ExtractedMarkdownMessage"), MAX_TEXT) ??
      (str(field(o, "RawHtmlBody"), MAX_TEXT * 3)
        ? htmlToText(String(field(o, "RawHtmlBody"))).slice(0, MAX_TEXT)
        : "");
    const sent = str(field(o, "SentAtDate"), 100);
    const sentAt = sent ? new Date(sent) : null;
    const score = Number(field(o, "SpamScore"));
    const attachments = (
      Array.isArray(field(o, "Attachments")) ? (field(o, "Attachments") as unknown[]) : []
    )
      .map(obj)
      .filter((a): a is Obj => !!a)
      .slice(0, 20)
      .map((a) => ({
        name: (str(field(a, "Name"), 200) ?? "attachment").replace(/[/\\]/g, "_"),
        contentType: str(field(a, "ContentType"), 200) ?? "application/octet-stream",
        size: Math.max(0, Number(field(a, "ContentLength")) || 0),
        downloadToken: str(field(a, "DownloadToken"), 500),
      }));
    out.push({
      externalId: str(Array.isArray(uuid) ? uuid[0] : uuid, 200),
      messageId: bracketed(str(field(o, "MessageId"), 500)),
      inReplyTo: messageIds(field(o, "InReplyTo"))[0] ?? null,
      references: messageIds(header("References")),
      fromEmail: from.email,
      fromName: from.name,
      replyTo: person(field(o, "ReplyTo"))?.email ?? null,
      to: people(field(o, "To")),
      cc: people(field(o, "Cc")),
      subject: str(field(o, "Subject"), 300) ?? "(no subject)",
      text,
      sentAt: sentAt && !Number.isNaN(sentAt.getTime()) ? sentAt : null,
      spamScore: Number.isFinite(score) ? score : null,
      attachments,
      isOurCopy: Boolean(header("X-Propfolio-Inbox")),
    });
  }
  return out;
}

/** Which of our addresses the email was for: the first recipient at our domain. */
export function ourMailbox(recipients: readonly string[], domain: string): string {
  const d = `@${domain.toLowerCase()}`;
  return recipients.find((r) => r.endsWith(d)) ?? `hello${d}`;
}

/** The subject without "Re:", "Fwd:" and the like, for matching a conversation. */
export function baseSubject(subject: string): string {
  let s = subject.trim();
  for (;;) {
    const next = s.replace(/^(re|fw|fwd|aw|sv)\s*(\[\d+\])?\s*:\s*/i, "");
    if (next === s) return s.toLowerCase();
    s = next;
  }
}

export function replySubject(subject: string): string {
  return /^re\s*:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`;
}

export function isSpam(score: number | null, threshold: number): boolean {
  return score !== null && score >= threshold;
}

/** A Message-ID for an email we send: `<id@domain>`. */
export function newMessageId(id: string, domain: string): string {
  return `<${id}@${domain}>`;
}

/** A local part staff may send from ("hello", "ezra.santos"). */
export function validLocalPart(v: string): boolean {
  return /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/.test(v);
}

/** The text of a reply with the earlier message quoted, as email programs do. */
export function quoted(
  body: string,
  earlier: { fromEmail: string; sentAt: string; text: string },
): string {
  const quote = earlier.text
    .split("\n")
    .slice(0, 80)
    .map((l) => `> ${l}`)
    .join("\n");
  return `${body.trim()}\n\nOn ${earlier.sentAt}, ${earlier.fromEmail} wrote:\n${quote}`;
}
