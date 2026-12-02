import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  /** Public base URL used in email links, e.g. https://leases.example.com */
  APP_URL: z.url().default("http://localhost:3000"),
  /** smtp: send through SMTP. log: don't send; record subject/recipient count only (dev/test). */
  MAIL_TRANSPORT: z.enum(["smtp", "log"]).default("smtp"),
  MAIL_FROM: z.string().min(3).default("Propfolio <no-reply@propfolio.local>"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  /** Don't email demo addresses (`.test`, `example.com` …). Set on hosted test/production servers. */
  MAIL_SKIP_TEST_DOMAINS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /** Secret for signing short-lived download links (≥ 32 characters). Required in production. */
  APP_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  /** Where uploaded documents are kept: `local` (a private folder) or `s3` (S3-compatible bucket). */
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_DIR: z.string().default("./storage"),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("ap-southeast-1"),
  /** Only for S3-compatible services other than AWS (e.g. DigitalOcean Spaces, MinIO). */
  S3_ENDPOINT: z.url().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /**
   * Scan uploads for viruses with ClamAV (`clamav`), or don't (`off`). ClamAV needs about 1.5 GB
   * of memory; see deploy/docker-compose.yml (profile "virus-scan").
   */
  UPLOAD_VIRUS_SCAN: z.enum(["off", "clamav"]).default("off"),
  CLAMAV_HOST: z.string().default("clamav"),
  CLAMAV_PORT: z.coerce.number().int().default(3310),
  /** Optional: report unexpected errors (type and code location only) to this Sentry project. */
  SENTRY_DSN: z.preprocess((v) => (v === "" ? undefined : v), z.url().optional()),
  SENTRY_ENVIRONMENT: z.string().optional(),
  /**
   * Multiplies every rate limit. Only for automated browser tests, which sign the same people in
   * far more often than anyone would; real servers leave it at 1.
   */
  RATE_LIMIT_SCALE: z.coerce.number().int().min(1).max(100).default(1),
  /** Check new passwords against breached passwords (Have I Been Pwned). `off` for tests. */
  PASSWORD_BREACH_CHECK: z.enum(["on", "off"]).default("on"),
  /** Test (UAT) version: shows the "Test version" banner and the "Send feedback" button. */
  UAT_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  /**
   * "Continue with Google" (OpenID Connect). Both set: the button appears. Create them in Google
   * Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application), with
   * `${APP_URL}/api/auth/google/callback` as the authorised redirect URI.
   */
  GOOGLE_CLIENT_ID: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  GOOGLE_CLIENT_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /** Cloudflare Turnstile bot check on the sign-up form. Both set: it is on. */
  TURNSTILE_SITE_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  TURNSTILE_SECRET_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /**
   * Who takes subscription payments. `demo`: a simulated checkout (test site and development only;
   * refused on a real production server). `none`: no online payment ("Email us" to upgrade).
   * `xendit`: Xendit invoices (card, GCash, Maya and more), with the two settings below.
   */
  PAYMENT_PROVIDER: z.enum(["demo", "xendit", "none"]).default("demo"),
  /** Xendit secret API key (Dashboard → Settings → API keys). Test keys start `xnd_development_`. */
  XENDIT_SECRET_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /** Xendit webhook verification token (Dashboard → Settings → Webhooks). */
  XENDIT_CALLBACK_TOKEN: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /** Where customers write to upgrade until online payment exists, e.g. hello@propfolio.ph. */
  SUPPORT_EMAIL: z.preprocess((v) => (v === "" ? undefined : v), z.email().optional()),
  /**
   * Urgent alerts to a phone with Pushover (pushover.net): the application's API token and the
   * user key of the person to alert. The second key is optional (a second contact).
   */
  PUSHOVER_APP_TOKEN: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  PUSHOVER_USER_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  PUSHOVER_SECOND_USER_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /**
   * A long random secret that Better Stack and Sentry add to the alert links they call
   * (`?token=…`). Without it, alerts from them are refused.
   */
  /** Brevo's API key (Settings → SMTP & API → API keys), for syncing leads to the marketing list. */
  BREVO_API_KEY: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /** The Brevo list that marketing emails go to (only leads who agreed to marketing). */
  BREVO_MARKETING_LIST_ID: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.coerce.number().int().positive().optional(),
  ),
  /** Sender for marketing email, on its own subdomain, e.g. "Propfolio <hello@news.propfolioph.com>". */
  MARKETING_MAIL_FROM: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(3).optional(),
  ),
  /** A GitHub token that can only open issues, for the agents' "create a GitHub issue". */
  GITHUB_ISSUES_TOKEN: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  GITHUB_REPOSITORY: z.string().default("ezrajedd-star/propfolio"),
  /** Each agent's own Anthropic key and gateway key (see src/config/agents.ts). */
  ANTHROPIC_API_KEY_SUPPORT: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  ANTHROPIC_API_KEY_GROWTH: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  ANTHROPIC_API_KEY_DIGEST: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  AGENT_KEY_SUPPORT: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  AGENT_KEY_GROWTH: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  AGENT_KEY_DIGEST: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  AGENT_KEY_ENGINEERING: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional(),
  ),
  /** Managed Agents: the environment and each agent's id (made by `pnpm agent:setup`). */
  MANAGED_AGENTS_ENVIRONMENT_ID: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().optional(),
  ),
  MANAGED_AGENT_ID_SUPPORT: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  MANAGED_AGENT_ID_GROWTH: z.preprocess((v) => (v === "" ? undefined : v), z.string().optional()),
  /** The secret in Brevo's inbound-email webhook link (console inbox). */
  INBOUND_WEBHOOK_TOKEN: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(16).optional(),
  ),
  MONITORING_WEBHOOK_TOKEN: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(24).optional(),
  ),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  cached ??= schema.parse(process.env);
  return cached;
}

/** Signing secret. Development and tests fall back to a fixed value; production must set one. */
export function appSecret(): string {
  const e = env();
  if (e.APP_SECRET) return e.APP_SECRET;
  if (e.NODE_ENV === "production") throw new Error("APP_SECRET is not set");
  return "development-only-secret-not-for-production-use";
}

/** Cookies get the Secure flag (and the __Host- prefix) whenever the app is served over HTTPS. */
export function isSecureDeployment(): boolean {
  return env().APP_URL.startsWith("https://");
}
