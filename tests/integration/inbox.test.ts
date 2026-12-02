process.env.INBOUND_WEBHOOK_TOKEN = "inbound-token-for-tests-123456";

import { beforeEach, describe, expect, it } from "vitest";

import { asSystem, db } from "@/server/db";
import { ForbiddenError } from "@/server/errors";
import {
  addSenderAsLead,
  composeEmail,
  getThread,
  listThreads,
  purgeOldMail,
  receiveInbound,
  replyToThread,
  setThreadStatus,
} from "@/server/inbox/service";
import { handleInboundWebhook } from "@/server/inbox/webhook";
import type { OutgoingMail } from "@/server/mail/transport";
import { logOutbox } from "@/server/mail/transport";
import { TEST_ACCOUNT_ID, makeStaff, makeUser, meta, resetDb } from "./helpers";

beforeEach(resetDb);

const TOKEN = "inbound-token-for-tests-123456";
const NOW = new Date("2026-12-03T02:00:00Z");
const PDF = new TextEncoder().encode("%PDF-1.4 made-up test file");

const email = (over: Record<string, unknown> = {}) => ({
  Uuid: [`b-${Math.random()}`],
  MessageId: `<m-${Math.random()}@mail.example.com>`,
  From: { Name: "Juana Example", Address: "juana@example.com" },
  To: [{ Address: "hello@propfolioph.com" }],
  Subject: "Pricing question",
  RawTextBody: "How much is Premium?",
  SentAtDate: "2026-12-03T01:00:00Z",
  SpamScore: 0.5,
  ...over,
});
const body = (...items: unknown[]) => ({ items });
const noFiles = async () => null;

function outbox() {
  const sent: OutgoingMail[] = [];
  return { sent, send: async (m: OutgoingMail) => void sent.push(m) };
}

describe("receiving email", () => {
  it("the webhook needs the secret token", async () => {
    expect((await handleInboundWebhook("wrong", JSON.stringify(body(email())))).status).toBe(401);
    expect((await handleInboundWebhook(null, "{}")).status).toBe(401);
    expect((await handleInboundWebhook(TOKEN, "not json")).status).toBe(400);
    expect(await asSystem(() => db.mailThread.count())).toBe(0);
  });

  it("keeps the email as plain text in a new conversation, once", async () => {
    await makeStaff("PLATFORM_OWNER");
    logOutbox.length = 0;
    const e = email({ RawTextBody: "", RawHtmlBody: "<p>Hi<script>x()</script></p>" });
    expect(await receiveInbound(body(e), NOW, noFiles)).toBe(1);
    expect(await receiveInbound(body(e), NOW, noFiles)).toBe(0);
    const [t] = await asSystem(() => db.mailThread.findMany({ include: { messages: true } }));
    expect(t).toMatchObject({
      mailbox: "hello@propfolioph.com",
      contactEmail: "juana@example.com",
      status: "OPEN",
      unread: true,
    });
    expect(t!.messages[0]!.text).toBe("Hi");
    // A copy for the owners, marked so it never comes back in.
    const copy = logOutbox.at(-1)!;
    expect(copy.subject).toBe("[Inbox] Pricing question");
    expect(copy.headers?.["X-Propfolio-Inbox"]).toBe("copy");
    expect(
      await receiveInbound(
        body(email({ Headers: { "X-Propfolio-Inbox": "copy" }, Subject: "[Inbox] x" })),
        NOW,
        noFiles,
      ),
    ).toBe(0);
  });

  it("links to the lead and the customer, and notes it on the lead", async () => {
    const lead = await asSystem(() =>
      db.lead.create({
        data: {
          name: "Juana",
          email: "juana@example.com",
          source: "MY_NETWORK",
          accountId: TEST_ACCOUNT_ID,
          lastActivityAt: NOW,
        },
      }),
    );
    await receiveInbound(body(email()), NOW, noFiles);
    const t = await asSystem(() => db.mailThread.findFirstOrThrow());
    expect(t).toMatchObject({ leadId: lead.id, accountId: TEST_ACCOUNT_ID });
    const acts = await asSystem(() => db.leadActivity.findMany({ where: { leadId: lead.id } }));
    expect(acts.map((a) => a.text)).toContain("Email received: Pricing question");
  });

  it("a customer's user is linked to their account", async () => {
    const owner = await makeUser("OWNER", { email: "owner.example@example.com" });
    await receiveInbound(
      body(email({ From: { Address: owner.email.toUpperCase() } })),
      NOW,
      noFiles,
    );
    expect(await asSystem(() => db.mailThread.findFirstOrThrow())).toMatchObject({
      accountId: TEST_ACCOUNT_ID,
      leadId: null,
    });
  });

  it("high spam scores go to Spam", async () => {
    await receiveInbound(body(email({ SpamScore: 9 })), NOW, noFiles);
    expect((await asSystem(() => db.mailThread.findFirstOrThrow())).status).toBe("SPAM");
  });

  it("keeps PDF attachments and explains the ones it didn't keep", async () => {
    await receiveInbound(
      body(
        email({
          Attachments: [
            {
              Name: "lease.pdf",
              ContentType: "application/pdf",
              ContentLength: 30,
              DownloadToken: "ok",
            },
            {
              Name: "tool.exe",
              ContentType: "application/octet-stream",
              ContentLength: 30,
              DownloadToken: "exe",
            },
            {
              Name: "big.pdf",
              ContentType: "application/pdf",
              ContentLength: 30_000_000,
              DownloadToken: "big",
            },
          ],
        }),
      ),
      NOW,
      async (token) => (token === "ok" ? PDF : new Uint8Array([1, 2, 3])),
    );
    const files = await asSystem(() =>
      db.mailAttachment.findMany({ orderBy: { fileName: "asc" } }),
    );
    expect(files.map((f) => [f.fileName, Boolean(f.storageKey), f.notKept])).toEqual([
      ["big.pdf", false, "Larger than 20 MB, so it wasn't kept."],
      ["lease.pdf", true, null],
      ["tool.exe", false, "Only PDF, JPG, PNG or Word files are kept."],
    ]);
  });
});

describe("conversations", () => {
  it("our reply goes from the address they wrote to, and their answer joins the conversation", async () => {
    await receiveInbound(body(email({ To: [{ Address: "ezra@propfolioph.com" }] })), NOW, noFiles);
    const t = await asSystem(() => db.mailThread.findFirstOrThrow());
    const support = await makeStaff("PLATFORM_SUPPORT");
    const { sent, send } = outbox();
    await replyToThread(support, t.id, { body: "Premium is ₱3,500.00 a month." }, meta, NOW, send);
    expect(sent[0]).toMatchObject({
      to: ["juana@example.com"],
      replyTo: "ezra@propfolioph.com",
      subject: "Re: Pricing question",
    });
    expect(sent[0]!.from).toMatch(/<ezra@propfolioph\.com>$/);
    expect(sent[0]!.inReplyTo).toMatch(/@mail\.example\.com>$/);
    expect(sent[0]!.text).toMatch(/^Premium is ₱3,500\.00 a month\.\n\nOn .* wrote:\n> How much/);

    // Their answer refers to our message: same conversation, even with a new subject.
    await setThreadStatus(support, t.id, "DONE", meta);
    await receiveInbound(
      body(email({ InReplyTo: sent[0]!.messageId, Subject: "Thanks, one more thing" })),
      NOW,
      noFiles,
    );
    expect(await asSystem(() => db.mailThread.count())).toBe(1);
    const again = await asSystem(() =>
      db.mailThread.findFirstOrThrow({ include: { messages: true } }),
    );
    expect(again).toMatchObject({ status: "OPEN", unread: true });
    expect(again.messages).toHaveLength(3);
  });

  it("the same subject from the same person within 30 days joins; later it starts afresh", async () => {
    await receiveInbound(body(email()), NOW, noFiles);
    await receiveInbound(body(email({ Subject: "RE: Pricing question" })), NOW, noFiles);
    expect(await asSystem(() => db.mailThread.count())).toBe(1);
    const later = new Date(NOW.getTime() + 40 * 86_400_000);
    await receiveInbound(body(email({ SentAtDate: later.toISOString() })), later, noFiles);
    expect(await asSystem(() => db.mailThread.count())).toBe(2);
  });

  it("a new email to a lead is logged on the lead and recorded as sent", async () => {
    const owner = await makeStaff("PLATFORM_OWNER");
    const lead = await asSystem(() =>
      db.lead.create({
        data: {
          name: "Pedro",
          email: "pedro@example.com",
          source: "MY_NETWORK",
          lastActivityAt: NOW,
        },
      }),
    );
    const { sent, send } = outbox();
    const t = await composeEmail(
      owner,
      { to: "Pedro@Example.com", subject: "Your demo", body: "Hi Pedro", from: "hello" },
      meta,
      NOW,
      send,
    );
    expect(sent[0]!.from).toMatch(/<hello@propfolioph\.com>$/);
    expect(t.leadId).toBe(lead.id);
    const acts = await asSystem(() => db.leadActivity.findMany({ where: { leadId: lead.id } }));
    expect(acts.map((a) => a.text)).toContain("Email sent: Your demo");
    await expect(
      composeEmail(
        owner,
        { to: "x@example.com", subject: "s", body: "b", from: "ceo" },
        meta,
        NOW,
        send,
      ),
    ).rejects.toThrow(/who it's from/);
  });

  it("when sending fails nothing is recorded as sent", async () => {
    const owner = await makeStaff("PLATFORM_OWNER");
    await expect(
      composeEmail(
        owner,
        { to: "x@example.com", subject: "s", body: "b", from: "hello" },
        meta,
        NOW,
        async () => {
          throw new Error("SMTP down");
        },
      ),
    ).rejects.toThrow();
    expect(await asSystem(() => db.mailMessage.count())).toBe(0);
  });

  it("add the sender to the pipeline", async () => {
    await receiveInbound(body(email()), NOW, noFiles);
    const t = await asSystem(() => db.mailThread.findFirstOrThrow());
    const owner = await makeStaff("PLATFORM_OWNER");
    const lead = await addSenderAsLead(owner, t.id, meta, NOW);
    expect(lead).toMatchObject({
      email: "juana@example.com",
      source: "EMAIL",
      name: "Juana Example",
    });
    expect((await asSystem(() => db.mailThread.findFirstOrThrow())).leadId).toBe(lead.id);
  });
});

describe("who can do what", () => {
  it("read-only staff can read (and it's logged) but not reply or send", async () => {
    await receiveInbound(body(email()), NOW, noFiles);
    const t = await asSystem(() => db.mailThread.findFirstOrThrow());
    const ro = await makeStaff("PLATFORM_READONLY");
    expect(await listThreads(ro)).toHaveLength(1);
    await getThread(ro, t.id, meta);
    expect(
      await asSystem(() => db.staffLog.count({ where: { action: "inbox.thread_viewed" } })),
    ).toBe(1);
    expect((await asSystem(() => db.mailThread.findFirstOrThrow())).unread).toBe(false);
    await expect(replyToThread(ro, t.id, { body: "x" }, meta, NOW)).rejects.toThrow(ForbiddenError);
    await expect(setThreadStatus(ro, t.id, "DONE", meta)).rejects.toThrow(ForbiddenError);
    await expect(
      composeEmail(ro, { to: "a@example.com", subject: "s", body: "b", from: "hello" }, meta),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe("retention", () => {
  it("conversations quiet for 24 months are deleted", async () => {
    await receiveInbound(body(email()), NOW, noFiles);
    expect(await purgeOldMail(new Date("2028-12-02T00:00:00Z"))).toBe(0);
    expect(await purgeOldMail(new Date("2028-12-04T00:00:00Z"))).toBe(1);
    expect(await asSystem(() => db.mailMessage.count())).toBe(0);
  });
});
