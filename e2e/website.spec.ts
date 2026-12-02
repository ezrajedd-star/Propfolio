import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

import { E2E_DATABASE_URL } from "../playwright.config";
import { signInAs } from "./fixtures";

/** The public website: the home page at "/", the interactive parts and "Book a demo". */
const db = new PrismaClient({ datasources: { db: { url: E2E_DATABASE_URL } } });
const DEMO_EMAIL = `demo.${Date.now()}@website.example`;

test.afterAll(async () => {
  await db.demoRequest.deleteMany({ where: { email: DEMO_EMAIL } });
  await db.$disconnect();
});

test("signed out, / is the website; signed in, / is the app", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Never miss a lease renewal again." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Start free" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Start free" })).toBeVisible();

  await signInAs(page, "admin");
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Never miss a lease renewal again." }),
  ).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main" }).first()).toBeVisible();
});

test("the header links reach every page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Site" });
  for (const [label, heading] of [
    ["Product", "Every lease, every peso"],
    ["Pricing", "Simple monthly plans"],
    ["Help", "How can we help?"],
    ["About", "We built the lease ledger"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(heading);
  }
});

test("the product preview switches screens", async ({ page }) => {
  await page.goto("/");
  const preview = page.getByRole("figure", { name: /preview of Propfolio/ });
  await preview.getByRole("tab", { name: "Reminder email" }).click();
  await expect(preview.getByText("3 leases need attention today")).toBeVisible();
  await preview.getByRole("tab", { name: "Rent schedule" }).click();
  await expect(preview.getByText("₱55,125.00")).toBeVisible();
  await preview.getByRole("tab", { name: "Payments" }).click();
  await expect(preview.getByText("31 days late")).toBeVisible();
});

test("the plan picker suggests a plan from the sliders", async ({ page }) => {
  await page.goto("/pricing");
  const units = page.getByLabel("How many units do you lease out?");
  await units.fill("2");
  await expect(page.getByText("2 units fit in Free")).toBeVisible();
  await units.fill("40");
  await expect(page.getByText("40 units fit in Pro")).toBeVisible();
  await page.getByLabel("How many people will sign in?").fill("3");
  await expect(
    page.getByText(/More than one person signing in is our Enterprise plan/),
  ).toBeVisible();
  await page.getByLabel("How many people will sign in?").fill("1");
  await units.fill("250");
  await expect(page.getByText(/More than 200 units is our Enterprise plan/)).toBeVisible();
});

test("the help centre search narrows the answers", async ({ page }) => {
  await page.goto("/help");
  await page.getByRole("searchbox", { name: "Search the help centre" }).fill("GCash");
  await expect(page.getByText("1 answer found")).toBeVisible();
  await page.getByText("How do I pay?").click();
  await expect(page.getByText(/by card, GCash or Maya/)).toBeVisible();
  await page.getByRole("searchbox").fill("zzzz");
  await expect(page.getByText(/No answer matches/)).toBeVisible();
});

test("unfinished parts are hidden until launch-ready", async ({ page }) => {
  // Customer stories: no page, no links, no quotes.
  expect((await page.goto("/customers"))?.status()).toBe(404);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Customer/ })).toHaveCount(0);
  await expect(page.getByText("Lessors who stopped chasing dates")).toHaveCount(0);
  // About us: no story, team or company details; the mission stays.
  await page.goto("/about");
  await expect(page.getByRole("heading", { name: "Our mission" })).toBeVisible();
  for (const h of ["Our story", "The people behind Propfolio.", "Company details."]) {
    await expect(page.getByRole("heading", { name: h })).toHaveCount(0);
  }
  await expect(page.getByText(/PLACEHOLDER|TO SUPPLY/)).toHaveCount(0);
  // Contact: no placeholder business details.
  await page.goto("/contact");
  await expect(page.getByText(/TO SUPPLY/)).toHaveCount(0);
  // Legal pages: full text, no placeholders.
  for (const path of ["/legal/terms", "/legal/privacy", "/legal/dpa", "/legal/refunds"]) {
    await page.goto(path);
    await expect(page.getByText(/\[(LAWYER|TO SUPPLY|PLACEHOLDER)/)).toHaveCount(0);
  }
});

test("Enterprise: talk to us, with the form ready", async ({ page }) => {
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { name: "Enterprise" })).toBeVisible();
  await page.getByRole("link", { name: "Talk to us" }).first().click();
  await expect(page.getByRole("heading", { name: "Talk to us about Enterprise" })).toBeVisible();
  await expect(page.getByLabel("Anything you'd like us to cover?")).toHaveValue(/Enterprise plan/);
});

test("book a demo: mistakes are explained, then the request is kept", async ({ page }) => {
  await page.goto("/contact#demo");
  await page.getByRole("button", { name: "Book my demo" }).click();
  await expect(page.getByText("Enter a name.")).toBeVisible();
  await expect(page.getByText("Choose how many units you lease out.")).toBeVisible();

  await page.getByLabel("Your name").fill("Dina Demo");
  await page.getByLabel("Work email").fill(DEMO_EMAIL);
  await page.getByRole("textbox", { name: "Company" }).fill("Demo Realty");
  await page.getByLabel("How many units do you lease out?").selectOption("11–50");
  await page.getByRole("button", { name: "Book my demo" }).click();
  await expect(page.getByText("Thank you! We'll be in touch.")).toBeVisible();
  await expect.poll(() => db.demoRequest.count({ where: { email: DEMO_EMAIL } })).toBe(1);
});

const LEAD_EMAIL = `lead.${Date.now()}@website.example`;

test.describe("more website pages", () => {
  test.afterAll(async () => {
    await db.websiteLead.deleteMany({ where: { email: LEAD_EMAIL } });
  });

  test("the free lease tracker downloads after name and email", async ({ page }) => {
    await page.goto("/resources");
    await page.getByRole("button", { name: "Get the free template" }).click();
    await expect(page.getByText("Enter a name.")).toBeVisible();
    await page.getByLabel("Your name").fill("Lito Lessor");
    await page.getByLabel("Email", { exact: true }).fill(LEAD_EMAIL);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Get the free template" }).click();
    expect((await download).suggestedFilename()).toBe("Propfolio lease tracker.xlsx");
    await expect(page.getByText("Your download has started.")).toBeVisible();
  });

  test("partners apply on the partner page", async ({ page }) => {
    await page.goto("/partners");
    await page.getByLabel("Your name").fill("Bea Broker");
    await page.getByLabel("Work email").fill(LEAD_EMAIL);
    await page.getByRole("textbox", { name: "Company" }).fill("Bea Realty");
    await page.getByLabel("What best describes you?").selectOption("Real estate broker");
    await page.getByRole("button", { name: "Apply to partner" }).click();
    await expect(page.getByText("Thank you for applying!")).toBeVisible();
    await expect
      .poll(() => db.websiteLead.count({ where: { email: LEAD_EMAIL, kind: "PARTNER" } }))
      .toBe(1);
  });

  test("the status page says whether things are working, with words", async ({ page }) => {
    await page.goto("/status");
    await expect(page.getByRole("heading", { name: "Database" })).toBeVisible();
    await expect(page.getByText("Working").first()).toBeVisible();
  });

  test("each property type page shows its standard reminders", async ({ page }) => {
    await page.goto("/for/industrial");
    await expect(page.getByText("180 days before the lease ends")).toBeVisible();
    await page.goto("/");
    await page
      .getByRole("link", { name: /Residential/ })
      .first()
      .click();
    await expect(page.getByText("7 days before the lease ends")).toBeVisible();
  });
});

test.describe("search engines, previews and statistics", () => {
  test("the test site asks search engines to stay away; the sitemap lists the pages", async ({
    request,
  }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /");
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/pricing</loc>");
    expect(sitemap).toContain("/for/industrial</loc>");
    expect(sitemap).not.toContain("/settings");
  });

  test("shared links get a preview image", async ({ page, request }) => {
    await page.goto("/pricing");
    const og = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    expect(og).toBeTruthy();
    const img = await request.get(new URL(og!).pathname);
    expect(img.status()).toBe(200);
    expect(img.headers()["content-type"]).toContain("image/png");
  });

  test("a visit is counted without anything personal, and only for website pages", async ({
    request,
  }) => {
    const before = await db.websiteStat.aggregate({
      _sum: { count: true },
      where: { kind: "VISIT", path: "/compare/excel", source: "Facebook" },
    });
    const ua = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1" };
    const res = await request.post("/api/v1/visit", {
      headers: ua,
      data: { path: "/compare/excel", referrer: "https://l.facebook.com/l.php?u=secret" },
    });
    expect(res.status()).toBe(204);
    expect(res.headers()["set-cookie"]).toContain("pf_landing=");
    // App pages and bots aren't counted.
    await request.post("/api/v1/visit", { headers: ua, data: { path: "/settings" } });
    await request.post("/api/v1/visit", {
      headers: { "user-agent": "Googlebot/2.1" },
      data: { path: "/compare/excel", referrer: "https://l.facebook.com/" },
    });
    const after = await db.websiteStat.aggregate({
      _sum: { count: true },
      where: { kind: "VISIT", path: "/compare/excel", source: "Facebook" },
    });
    expect((after._sum.count ?? 0) - (before._sum.count ?? 0)).toBe(1);
    expect(await db.websiteStat.count({ where: { path: "/settings" } })).toBe(0);
  });
});
