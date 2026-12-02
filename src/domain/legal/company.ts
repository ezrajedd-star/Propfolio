/**
 * Propfolio's own business details, shown on the public pages (Contact, the policies, the footer).
 * ONE place to fill in. A detail left as null isn't shown anywhere (soft launch): fill it in and it
 * appears. The contact email comes from SUPPORT_EMAIL (server setting).
 */
export const COMPANY: {
  tradeName: string;
  /** As registered with DTI or SEC. */
  legalName: string | null;
  /** DTI/SEC registration and BIR TIN, once issued. */
  registration: string | null;
  address: string | null;
  phone: string | null;
  hours: string;
  /** Where the data is kept, for the Privacy Policy. */
  dataHosting: string;
} = {
  tradeName: "Propfolio",
  legalName: null,
  registration: null,
  address: null,
  phone: null,
  hours: "Monday to Friday, 9:00 AM to 6:00 PM (Philippine time), except public holidays",
  dataHosting: "DigitalOcean's data centre in Singapore",
};

/**
 * Companies that process customers' data for us, shown on the Privacy Policy and DPA pages.
 * The lawyer confirms the wording and the list before launch.
 */
export const SUB_PROCESSORS: { name: string; purpose: string; note?: string }[] = [
  { name: "DigitalOcean", purpose: "Hosting the app and its database (Singapore)" },
  { name: "Brevo", purpose: "Sending emails (sign-in codes, reminders, support replies)" },
  { name: "Xendit", purpose: "Taking subscription payments" },
  { name: "Sentry", purpose: "Error reports (the type of error and where in the code only)" },
  {
    name: "Anthropic",
    purpose:
      "AI assistance for support replies and sales follow-ups. Personal details are masked first, tenant records are never sent, and the conversation history is deleted after 30 days.",
  },
];

/** The public pages, in footer order. The payment partner checks that each of these exists. */
export const PUBLIC_PAGES = [
  { href: "/pricing", label: "Pricing" },
  { href: "/legal/terms", label: "Terms of Service" },
  { href: "/legal/privacy", label: "Privacy Policy" },
  { href: "/legal/dpa", label: "Data Processing Agreement" },
  { href: "/legal/refunds", label: "Refunds and cancellation" },
  { href: "/contact", label: "Contact" },
] as const;

/** True when a detail hasn't been filled in yet. */
export function isPlaceholder(value: string | null | undefined): boolean {
  return !value;
}
