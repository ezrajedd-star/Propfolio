import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/** The secret in the inbound-email webhook link, for the console inbox test. */
export const E2E_INBOUND_TOKEN = "e2e-inbound-token-0123456789";
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://propfolio:propfolio@localhost:5432/propfolio_e2e";
export const E2E_APP_SECRET = "e2e-only-signing-secret-0123456789abcdef";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH }
      : undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /responsive\.spec\.ts/ },
    { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    // Runs the production build (`pnpm build` first).
    command: `pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      APP_URL: `http://localhost:${PORT}`,
      MAIL_TRANSPORT: "log",
      APP_SECRET: E2E_APP_SECRET,
      STORAGE_DIR: `${process.env.TMPDIR ?? "/tmp"}/propfolio-e2e-storage`,
      UAT_MODE: "true",
      PASSWORD_BREACH_CHECK: "off",
      // The suite signs the same few people in dozens of times in a few minutes.
      RATE_LIMIT_SCALE: "10",
      INBOUND_WEBHOOK_TOKEN: E2E_INBOUND_TOKEN,
    },
  },
});
