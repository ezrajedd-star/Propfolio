import { describe, expect, it } from "vitest";

import { COMPANY, PUBLIC_PAGES, SUB_PROCESSORS, isPlaceholder } from "./company";

describe("company details", () => {
  it.each([
    ["", true],
    [null, true],
    ["Propfolio Inc., 1 Ayala Ave, Makati", false],
  ])("%s is a placeholder: %s", (v, expected) => expect(isPlaceholder(v)).toBe(expected));

  it("nothing on the site says [TO SUPPLY] or [LAWYER …]", () => {
    expect(JSON.stringify({ COMPANY, SUB_PROCESSORS })).not.toMatch(/\[(TO SUPPLY|LAWYER)/);
  });

  it("the trade name is set; every page the payment partner checks is listed", () => {
    expect(isPlaceholder(COMPANY.tradeName)).toBe(false);
    expect(PUBLIC_PAGES.map((p) => p.label)).toEqual([
      "Pricing",
      "Terms of Service",
      "Privacy Policy",
      "Data Processing Agreement",
      "Refunds and cancellation",
      "Contact",
    ]);
  });
});
