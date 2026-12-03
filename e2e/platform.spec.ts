import { createHash, randomBytes } from "node:crypto";

import { PrismaClient } from "@prisma/client";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { E2E_DATABASE_URL, E2E_INBOUND_TOKEN } from "../playwright.config";
import { base32Decode, totpCode, totpStep } from "../src/domain/auth/totp";
import { PASSWORD, PLATFORM_ADMIN, USERS, signIn, signInAs } from "./fixtures";

/** The platform admin (Propfolio staff) area, from sign-in to suspending an account. */
test.describe.configure({ mode: "serial" });

/** A code for the next 30-second step, so a code is never reused within a run. */
let lastStep = 0;
function nextCode(secret: string = PLATFORM_ADMIN.totpSecret) {
  // Another person's fresh authenticator: today's code is fine.
  if (secret !== PLATFORM_ADMIN.totpSecret)
    return totpCode(base32Decode(secret), totpStep(new Date()));
  const step = Math.max(totpStep(new Date()), lastStep + 1);
  lastStep = step;
  return totpCode(base32Decode(secret), step);
}

/** Automated WCAG 2.1 AA check of the console page that is open. */
async function axe(page: Page, label: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForLoadState("networkidle");
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const problems = r.violations.map((v) => `${label}: ${v.id} (${v.nodes.length}×)`);
  expect(problems, problems.join("\n")).toEqual([]);
}

async function platformSignIn(page: Page) {
  await page.goto("/platform/login");
  await page.getByLabel("Email").fill(PLATFORM_ADMIN.email);
  await page.getByLabel("Password", { exact: true }).fill(PLATFORM_ADMIN.password);
  await page.getByRole("textbox", { name: "6-digit code" }).fill(nextCode());
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

test("signed-out visitors and customers can't open the platform area", async ({ page }) => {
  await page.goto("/platform");
  await expect(page).toHaveURL(/\/platform\/login/);
  await signInAs(page, "admin");
  await page.goto("/platform/accounts/00000000-0000-7000-8000-0000000e2e01");
  await expect(page).toHaveURL(/\/platform\/login/);
});

test("a wrong code is refused with the same message as a wrong password", async ({ page }) => {
  await page.goto("/platform/login");
  await page.getByLabel("Email").fill(PLATFORM_ADMIN.email);
  await page.getByLabel("Password", { exact: true }).fill(PLATFORM_ADMIN.password);
  await page.getByRole("textbox", { name: "6-digit code" }).fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "That didn't work" })).toBeVisible();
});

test("Today shows the numbers; the menu has the console sections", async ({ page }) => {
  // A customer asks for help first, so there is a ticket to answer.
  const customer = await page.context().browser()!.newPage();
  await signInAs(customer, "staff");
  await customer.getByRole("button", { name: "Help" }).first().click();
  await customer.getByLabel("What is it about?").selectOption("HOW_TO");
  await customer
    .getByLabel("What happened, or what do you need?")
    .fill("How do I print a lease summary for the bank?");
  await customer.getByRole("button", { name: "Send", exact: true }).click();
  await expect(customer.getByRole("heading", { name: "We got your request" })).toBeVisible();

  await platformSignIn(page);
  const nav = page.getByRole("navigation", { name: "Console" }).first();
  for (const section of [
    "Today",
    "Accounts",
    "Pipeline",
    "Tickets",
    "Approvals",
    "Billing",
    "Agents",
    "System health",
    "Staff log",
    "Staff",
  ]) {
    await expect(nav.getByRole("link", { name: section, exact: true })).toBeVisible();
  }
  await expect(page.getByText("Monthly recurring revenue")).toBeVisible();
  await expect(page.getByText("Trials ending in 7 days")).toBeVisible();
  await axe(page, "Today");
  await page.goto("/platform/accounts");
  await axe(page, "Accounts");
  await page.goto("/platform/payments");
  await axe(page, "Billing");
  // The pipeline: add a lead and move it.
  await page.goto("/platform/pipeline");
  await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
  await axe(page, "Pipeline board");
  await page.getByRole("link", { name: "Add a lead" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Lito Lead");
  await page.getByLabel("Company").fill("Lead Realty");
  await page.getByRole("button", { name: "Add lead" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lito Lead" })).toBeVisible();
  await axe(page, "Lead");
  await page.getByLabel("Stage").selectOption("CONTACTED");
  await page.getByRole("button", { name: "Move" }).click();
  await expect(page.getByText("New → Contacted")).toBeVisible();
  await page.goto("/platform/pipeline?view=list");
  await expect(page.getByRole("link", { name: "Lito Lead" })).toBeVisible();

  await page.goto("/platform/tickets");
  await axe(page, "Tickets");
  await page.getByRole("link", { name: /How do I print a lease summary/ }).click();
  await axe(page, "Ticket");
  await page.getByLabel("Reply", { exact: true }).fill("Open the lease and choose Print summary.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText(/Reply sent by email|email didn't go out/)).toBeVisible();
  await customer.goto("/requests");
  await customer.getByRole("link", { name: /How do I print a lease summary/ }).click();
  await expect(customer.getByText("Open the lease and choose Print summary.")).toBeVisible();
  await expect(customer.getByText("Waiting for your reply")).toBeVisible();
  await customer.close();
  // The inbox: an email arrives (as Brevo would post it), staff read and answer it.
  const inbound = await page.request.post(`/api/v1/inbound/brevo?token=${E2E_INBOUND_TOKEN}`, {
    data: {
      items: [
        {
          Uuid: [`e2e-${Date.now()}`],
          MessageId: `<e2e-${Date.now()}@mail.example.com>`,
          From: { Name: "Ines Inbox", Address: "ines.inbox@example.com" },
          To: [{ Address: "hello@propfolioph.com" }],
          Subject: "Do you import from Excel?",
          RawTextBody: "Hello, can I bring my lease spreadsheet?",
          SpamScore: 0.1,
        },
      ],
    },
  });
  expect(inbound.status()).toBe(200);
  // Reached from the menu, as staff would.
  await page.getByRole("link", { name: "Inbox", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
  await axe(page, "Inbox");
  await page.getByRole("link", { name: /Do you import from Excel\?/ }).click();
  await expect(page.getByText("Hello, can I bring my lease spreadsheet?")).toBeVisible();
  await axe(page, "Email conversation");
  await page.getByLabel("Your reply").fill("Yes: use Import in Settings.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Reply sent ✓")).toBeVisible();
  await expect(page.getByText(/^Yes: use Import in Settings\./)).toBeVisible();
  await page.getByRole("button", { name: "Add to the pipeline" }).click();
  await expect(page.getByRole("link", { name: "Ines Inbox" })).toBeVisible();
  await page.goto("/platform/inbox/new");
  await axe(page, "New email");

  // The help centre: write an article, publish it, see it on the website.
  await page.goto("/platform/help/new");
  await page.getByLabel("Title").fill("How do I add a building?");
  await page
    .getByLabel("Article")
    .fill(
      "Go to Settings, then Buildings and units, then Add building.\n\n- Give it a name\n- Save",
    );
  await page.getByRole("button", { name: "Save as a draft" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "How do I add a building?" }),
  ).toBeVisible();
  await axe(page, "Help article");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByText("Published ✓")).toBeVisible();
  const visitor = await page.context().browser()!.newPage();
  await visitor.goto("/help/articles");
  await visitor.getByRole("link", { name: /How do I add a building/ }).click();
  await expect(
    visitor.getByRole("heading", { level: 1, name: "How do I add a building?" }),
  ).toBeVisible();
  await expect(visitor.getByRole("listitem").filter({ hasText: "Give it a name" })).toBeVisible();
  await visitor.close();

  await page.goto("/platform/agents");
  await expect(page.getByRole("heading", { level: 1, name: "Agents" })).toBeVisible();
  await expect(page.getByText("Support agent", { exact: true })).toBeVisible();
  await axe(page, "Agents");
  await page.goto("/platform/approvals");
  await expect(page.getByText("Nothing is waiting.")).toBeVisible();
  await axe(page, "Approvals");
  await page.goto("/platform/health");
  await expect(page.getByRole("heading", { level: 1, name: "System health" })).toBeVisible();
  await expect(page.getByText("All systems normal")).toBeVisible();
  await axe(page, "System health");
  await page.goto("/platform");
  await page.getByRole("link", { name: "Staff log", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Staff log" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Opened Today" }).first()).toBeVisible();
  await axe(page, "Staff log");

  // The Owner adds a staff member and gets a one-time link.
  await page.getByRole("link", { name: "Staff", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Staff" })).toBeVisible();
  await expect(page.getByText("This is you")).toBeVisible();
  await axe(page, "Staff");
  await page.getByLabel("Name").fill("Rhea Readonly");
  await page.getByLabel("Email").fill(`rhea.${Date.now()}@e2e.test`);
  await page.getByRole("button", { name: "Add staff member" }).click();
  await expect(page.getByText(/Send this link to Rhea Readonly/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Role for Rhea Readonly" })).toBeVisible();
});

test("lists accounts with no tenant data, and suspends and reactivates one", async ({ page }) => {
  await platformSignIn(page);
  await page.getByRole("link", { name: "Accounts", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Accounts" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Leasing Co." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Other Leasing Inc." })).toBeVisible();
  for (const tenant of ["Overdue Trading", "ABC Corporation", "Calendar Test Co"]) {
    await expect(page.getByText(tenant)).toHaveCount(0);
  }

  await page.getByRole("link", { name: "Other Leasing Inc." }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Other Leasing Inc." })).toBeVisible();
  await expect(page.getByText(`${USERS.other.name} (${USERS.other.email})`)).toBeVisible();
  // Enterprise accounts have no trial.
  await expect(page.getByText("Enterprise accounts don't have a trial.")).toBeVisible();

  // On Premium: extend the trial and record a bank transfer.
  await page.getByLabel("Plan", { exact: true }).selectOption("PREMIUM");
  await page.getByLabel("Reason for the change").fill("E2E check");
  await page.getByRole("button", { name: "Change plan" }).click();
  await expect(page.getByLabel("Last day of the trial")).toBeVisible();
  await page.getByLabel("Last day of the trial").fill("2099-12-31");
  await page.getByLabel("Why", { exact: true }).fill("E2E check");
  await page.getByRole("button", { name: "Extend trial" }).click();
  await expect(page.getByText("Trial extended ✓")).toBeVisible();
  await expect(page.getByText("31 Dec 2099").first()).toBeVisible();

  await page.getByLabel("Amount received").fill("18,000");
  await page.getByLabel("Paid until").fill("2099-01-31");
  await page.getByLabel("Bank reference").fill("E2E-BDO-1");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("cell", { name: "E2E-BDO-1" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "₱18,000.00" })).toBeVisible();

  // Support access: the customer allows it, and staff open their app in support mode.
  const owner = await page.context().browser()!.newPage();
  await signInAs(owner, "other");
  await owner.goto("/settings/support-access");
  await owner.getByLabel("3 days").check();
  await owner.getByRole("button", { name: "Allow Propfolio support access" }).click();
  await expect(owner.getByText("Propfolio support access is on ✓")).toBeVisible();
  await owner.reload();
  await expect(
    owner.getByRole("note").filter({ hasText: "Propfolio support can access this account" }),
  ).toBeVisible();
  await owner.close();

  await page.reload();
  await page.getByRole("button", { name: "Open their app in support mode" }).click();
  await expect(page.getByRole("note").filter({ hasText: "Support mode" })).toBeVisible();
  await page.goto("/settings/users");
  await expect(page.getByText("Propfolio support can't open this")).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Leave support mode" }).click();
  await expect(page).toHaveURL(/\/platform\/accounts\/.+support=ended/);
  await expect(
    page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ hasText: "Opened the app in support mode" }),
  ).toBeVisible();

  // Suspend: its people can't sign in.
  await page.getByRole("button", { name: "Suspend account" }).click();
  await page.getByRole("dialog").getByLabel("Reason").fill("E2E suspension check");
  await page.getByRole("dialog").getByRole("button", { name: "Suspend account" }).click();
  await expect(page.getByText("Suspended", { exact: true }).first()).toBeVisible();

  const customer = await page.context().browser()!.newPage();
  await signIn(customer, USERS.other.email, PASSWORD);
  await expect(customer.getByRole("alert").filter({ hasText: "account is paused" })).toBeVisible();

  await page.getByRole("button", { name: "Reactivate account" }).click();
  await expect(page.getByText("can sign in again ✓")).toBeVisible();
  await signInAs(customer, "other");
  await customer.close();

  await expect(
    page.getByRole("main").getByRole("listitem").filter({ hasText: "Account suspended" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/platform\/login\?reason=signed-out/);
});

test("a new platform admin sets up their password and authenticator from the one-time link", async ({
  page,
}) => {
  const db = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
  const token = randomBytes(32).toString("base64url");
  await db.platformAdmin.upsert({
    where: { email: "newbie@e2e.test" },
    create: {
      email: "newbie@e2e.test",
      name: "Nina New",
      setupTokenHash: createHash("sha256").update(token).digest("hex"),
      setupTokenExpiresAt: new Date(Date.now() + 3_600_000),
    },
    update: {},
  });
  await db.$disconnect();

  // Copied from a narrow server console, the link can pick up a line break where it wrapped.
  await page.goto(`/platform/setup?token=${token.slice(0, 20)}%0A%20${token.slice(20)}`);
  await expect(page.getByRole("heading", { name: "Welcome, Nina New" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code for your authenticator app" })).toBeVisible();
  const secret = (await page.locator(".font-mono").innerText()).replace(/\s/g, "");
  await page.getByLabel("Password", { exact: true }).fill("a new platform passphrase");
  await page.getByLabel("Type it again").fill("a new platform passphrase");
  await page.getByRole("textbox", { name: "6-digit code" }).fill(nextCode(secret));
  await page.getByRole("button", { name: "Finish set-up" }).click();
  await expect(page.getByText("You're all set")).toBeVisible();

  // The link worked once.
  await page.goto(`/platform/setup?token=${token}`);
  await expect(page.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();
});
