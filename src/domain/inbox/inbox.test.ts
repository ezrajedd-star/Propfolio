import { describe, expect, it } from "vitest";

import {
  baseSubject,
  htmlToText,
  isSpam,
  messageIds,
  newMessageId,
  normaliseEmail,
  ourMailbox,
  parseBrevoInbound,
  quoted,
  replySubject,
  validLocalPart,
} from "./inbox";

const item = (over: Record<string, unknown> = {}) => ({
  Uuid: ["brevo-1"],
  MessageId: "<abc@mail.example.com>",
  InReplyTo: "<ours-1@propfolioph.com>",
  From: { Name: "Juana Example", Address: "Juana@Example.com" },
  To: [{ Name: null, Address: "hello@propfolioph.com" }],
  Cc: [{ Address: "boss@example.com" }],
  ReplyTo: null,
  SentAtDate: "Tue, 02 Dec 2026 09:00:00 +0800",
  Subject: "Re: Pricing question",
  RawTextBody: "Hi, how much is Premium?",
  RawHtmlBody: "<p>Hi</p>",
  SpamScore: 1.2,
  Attachments: [
    {
      Name: "lease.pdf",
      ContentType: "application/pdf",
      ContentLength: 2048,
      DownloadToken: "tok",
    },
  ],
  Headers: { References: "<ours-0@propfolioph.com> <ours-1@propfolioph.com>" },
  ...over,
});

describe("parseBrevoInbound", () => {
  it("reads Brevo's fields", () => {
    const [e] = parseBrevoInbound({ items: [item()] });
    expect(e).toMatchObject({
      externalId: "brevo-1",
      messageId: "<abc@mail.example.com>",
      inReplyTo: "<ours-1@propfolioph.com>",
      references: ["<ours-0@propfolioph.com>", "<ours-1@propfolioph.com>"],
      fromEmail: "juana@example.com",
      fromName: "Juana Example",
      to: ["hello@propfolioph.com"],
      cc: ["boss@example.com"],
      subject: "Re: Pricing question",
      text: "Hi, how much is Premium?",
      spamScore: 1.2,
      isOurCopy: false,
    });
    expect(e!.sentAt?.toISOString()).toBe("2026-12-02T01:00:00.000Z");
    expect(e!.attachments).toEqual([
      { name: "lease.pdf", contentType: "application/pdf", size: 2048, downloadToken: "tok" },
    ]);
  });

  it.each([
    ["no items", {}],
    ["items not a list", { items: "x" }],
    ["not an object", "hello"],
  ])("%s → nothing", (_, body) => expect(parseBrevoInbound(body)).toEqual([]));

  it("skips an email without a sender, keeps the rest", () => {
    const r = parseBrevoInbound({ items: [item({ From: null }), item({ Uuid: "b-2" })] });
    expect(r.map((e) => e.externalId)).toEqual(["b-2"]);
  });

  it("falls back to the HTML as text, and tolerates camelCase and plain addresses", () => {
    const [e] = parseBrevoInbound({
      items: [
        {
          uuid: "c-1",
          from: "Pedro Example <pedro@example.com>",
          to: ["support@propfolioph.com"],
          subject: "",
          rawHtmlBody: "<p>Hello<br>there</p><script>alert(1)</script>",
          messageId: "xyz@example.com",
        },
      ],
    });
    expect(e).toMatchObject({
      fromEmail: "pedro@example.com",
      fromName: "Pedro Example",
      subject: "(no subject)",
      text: "Hello\nthere",
      messageId: "<xyz@example.com>",
    });
  });

  it("marks our own copy notifications so they never loop", () => {
    const [e] = parseBrevoInbound({ items: [item({ Headers: { "X-Propfolio-Inbox": "copy" } })] });
    expect(e!.isOurCopy).toBe(true);
  });
});

describe("helpers", () => {
  it.each([
    [["hello@propfolioph.com"], "hello@propfolioph.com"],
    [["someone@else.com", "Ezra@PropfolioPH.com".toLowerCase()], "ezra@propfolioph.com"],
    [["someone@else.com"], "hello@propfolioph.com"],
  ])("mailbox for %j is %s", (to, box) => expect(ourMailbox(to, "propfolioph.com")).toBe(box));

  it.each([
    ["Re: Pricing", "pricing"],
    ["RE: Fwd: re:  Pricing", "pricing"],
    ["AW[2]: Pricing", "pricing"],
    ["Pricing re: plans", "pricing re: plans"],
  ])("base subject of %j", (s, base) => expect(baseSubject(s)).toBe(base));

  it.each([
    ["Pricing", "Re: Pricing"],
    ["Re: Pricing", "Re: Pricing"],
    ["RE:Pricing", "RE:Pricing"],
  ])("reply subject of %j", (s, r) => expect(replySubject(s)).toBe(r));

  it.each([
    [null, false],
    [4.9, false],
    [5, true],
  ])("spam score %s → %s", (score, spam) => expect(isSpam(score, 5)).toBe(spam));

  it.each([
    ["hello", true],
    ["ezra.santos", true],
    ["Hello", false],
    ["-x", false],
    ["a b", false],
    ["", false],
  ])("local part %j valid: %s", (v, ok) => expect(validLocalPart(v)).toBe(ok));

  it("message ids, emails, html and quoting", () => {
    expect(messageIds("<a@x> junk <b@y>")).toEqual(["<a@x>", "<b@y>"]);
    expect(newMessageId("123", "propfolioph.com")).toBe("<123@propfolioph.com>");
    expect(normaliseEmail(" <A@B.co> ")).toBe("a@b.co");
    expect(normaliseEmail("not an email")).toBeNull();
    expect(htmlToText("<style>x{}</style><div>A&amp;B</div>")).toBe("A&B");
    expect(quoted("Thanks!", { fromEmail: "a@b.co", sentAt: "2 Dec 2026", text: "Q1\nQ2" })).toBe(
      "Thanks!\n\nOn 2 Dec 2026, a@b.co wrote:\n> Q1\n> Q2",
    );
  });
});
