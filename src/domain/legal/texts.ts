/**
 * The text of the legal documents, in plain language, written from how Propfolio actually works
 * (soft launch, 2 Dec 2026). Have a lawyer review it before a wider launch; when the text
 * changes, change the document's `version` in documents.ts so everyone accepts it again.
 */
import { CLOSED_KEEP_DAYS } from "@/domain/accounts/closing";
import type { LegalDocumentName } from "./documents";

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

const DEMO_KEEP = "one year";

export const LEGAL_TEXTS: Record<LegalDocumentName, { intro: string; sections: LegalSection[] }> = {
  TERMS: {
    intro:
      "These terms are the agreement between you and Propfolio when you use propfolioph.com and the Propfolio app. By creating an account or signing in, you agree to them.",
    sections: [
      {
        heading: "What Propfolio is",
        paragraphs: [
          "Propfolio is software for lessors in the Philippines. It keeps your buildings, units, tenants, leases, rent schedules, payments and documents in one place, and reminds you before leases end.",
          "Propfolio is a record-keeping tool. It does not give legal, tax or accounting advice. Check with your lawyer or accountant for your own case.",
        ],
      },
      {
        heading: "Your account",
        paragraphs: [
          "The person who creates the account is its Owner. The Owner decides who else can sign in and what each person can do.",
          "Keep your password and two-step sign-in to yourself. You are responsible for what happens under your sign-in. Tell us straight away if you think someone else has used it.",
        ],
      },
      {
        heading: "Your data",
        paragraphs: [
          "The information you put into Propfolio stays yours. You can export it at any time, on every plan.",
          "You are responsible for having the right to record your tenants' personal information and for using it lawfully under the Data Privacy Act of 2012. We handle that information only to run Propfolio for you, as set out in our Data Processing Agreement.",
        ],
      },
      {
        heading: "Plans and payment",
        paragraphs: [
          "Free, Pro and Premium are monthly plans with the prices shown on our pricing page, in Philippine pesos. Enterprise is priced and agreed with you in writing.",
          "New accounts get a free Premium trial. No card is needed, and nothing is charged when it ends. How cancelling and refunds work is on our Refunds and cancellation page.",
          "If we change a price, we will email the account Owner at least 30 days before it applies.",
        ],
      },
      {
        heading: "Fair use",
        paragraphs: [
          "Don't use Propfolio for anything unlawful, don't try to break into or overload it, and don't upload files you have no right to share or that contain viruses.",
          "We may suspend an account that does these things, or that stays unpaid after the grace period. We will tell the Owner why.",
        ],
      },
      {
        heading: "Keeping Propfolio running",
        paragraphs: [
          "We work to keep Propfolio available and your data safe, and we back it up every day. Sometimes we need short maintenance breaks, and things can go wrong; the status page shows how Propfolio is doing.",
        ],
      },
      {
        heading: "Closing your account",
        paragraphs: [
          `The Owner can close the account at any time. For ${CLOSED_KEEP_DAYS} days it can be reopened with everything as it was; after that, all its data is deleted for good.`,
        ],
      },
      {
        heading: "Responsibility",
        paragraphs: [
          "As far as the law allows, Propfolio is provided as it is, and our total responsibility for any claim is limited to what you paid us in the three months before it. We are not responsible for indirect losses, such as lost profits. Nothing in these terms limits rights you have that the law says cannot be limited.",
        ],
      },
      {
        heading: "Changes and governing law",
        paragraphs: [
          "If we change these terms, we will tell you and ask you to accept the new version the next time you sign in.",
          "These terms are governed by the laws of the Philippines.",
        ],
      },
    ],
  },
  PRIVACY: {
    intro:
      "This policy explains what personal information Propfolio collects, why, and what you can do about it, in line with the Data Privacy Act of 2012.",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "About you and your team: names, email addresses, a mobile number if you give one, your company name, and your password (stored only in a scrambled form we can't read).",
          "Security records: when you sign in, and the internet address and browser used, so we can protect your account.",
          "Billing: your plan and payment records. Card and e-wallet details are handled by our payment partner, Xendit; we never see them.",
          "On our website: if you book a demo or leave your email, what you type in the form. Website visits are counted without cookies and without storing your internet address.",
        ],
      },
      {
        heading: "Your tenants' information",
        paragraphs: [
          "The tenant details, leases, payments and documents you record are yours: you are the personal information controller, and we process them only to run Propfolio for you, as set out in our Data Processing Agreement. We never use them for marketing and never sell them.",
        ],
      },
      {
        heading: "Why we use it",
        paragraphs: [
          "To run your account; to send sign-in codes, reminders and service emails; to answer your questions; to keep Propfolio secure; and to bill you.",
          "We send marketing emails only if you agreed to them, and every one has an unsubscribe link.",
        ],
      },
      {
        heading: "Who helps us",
        paragraphs: [
          "A few companies help us run Propfolio; they are listed below. They may use the information only to provide their service to us.",
          "AI assistance (for drafting support replies and sales follow-ups) never receives your tenant records, and personal details are hidden before anything is sent.",
        ],
      },
      {
        heading: "How long we keep it",
        paragraphs: [
          `While your account is open. After it is closed, everything is kept for ${CLOSED_KEEP_DAYS} days in case you want to reopen it, then deleted. Backups roll over within 30 days after that.`,
          `Demo requests and website enquiries are deleted after ${DEMO_KEEP}.`,
        ],
      },
      {
        heading: "How we protect it",
        paragraphs: [
          "Connections are encrypted (HTTPS). Two-step sign-in protects every account. Each account's records are kept separate in the database, and every change is recorded in an audit log. Backups are encrypted before they leave our server.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          "You can ask to see, correct, download or delete your personal information, and object to how we use it. Many of these you can do yourself in Settings; for anything else, email us.",
          "If you are not satisfied with our answer, you can complain to the National Privacy Commission (privacy.gov.ph).",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "We use one cookie to keep you signed in, and nothing for advertising or tracking.",
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "If we change this policy, we will tell you and ask you to accept the new version the next time you sign in.",
        ],
      },
    ],
  },
  DPA: {
    intro:
      "This agreement covers the personal information about your tenants and others that you record in Propfolio. You (the account) are the personal information controller; Propfolio is the personal information processor. It forms part of our Terms of Service.",
    sections: [
      {
        heading: "What we do with your data",
        paragraphs: [
          "We process it only to provide Propfolio to you and as you instruct us through the app. We don't use it for our own purposes, and we never sell it.",
        ],
      },
      {
        heading: "Our people",
        paragraphs: [
          "Only people at Propfolio who need to, and who are bound to keep it confidential, can reach your data. Our support team can open your account only when your Owner or a User Admin turns on support access, for the time they choose, and every look is recorded. In an emergency, such as repairing damaged data, a senior team member may act directly; that is recorded and reported to your Owner too.",
        ],
      },
      {
        heading: "Security",
        paragraphs: [
          "We keep organisational, physical and technical measures in place: encrypted connections, two-step sign-in, separation of each account's records, an audit log, file checks on uploads, short-lived download links, and encrypted daily backups.",
        ],
      },
      {
        heading: "Sub-processors",
        paragraphs: [
          "We use the companies listed below. We will tell account Owners before adding or replacing one, so you can object.",
        ],
      },
      {
        heading: "Helping you",
        paragraphs: [
          "Propfolio gives you tools to find, correct, export and delete personal information, so you can answer requests from your tenants. We will help with anything those tools don't cover.",
        ],
      },
      {
        heading: "Security incidents",
        paragraphs: [
          "If a breach affects your data, we will tell your account Owner without undue delay, and within 72 hours of becoming aware of it, with what we know and what we are doing, so you can meet your own duties to the National Privacy Commission.",
        ],
      },
      {
        heading: "At the end",
        paragraphs: [
          `You can export your data at any time. When the account is closed, we keep it for ${CLOSED_KEEP_DAYS} days in case you reopen it, then delete it; backups roll over within 30 days after that.`,
        ],
      },
    ],
  },
};
