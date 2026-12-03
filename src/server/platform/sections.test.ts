import { describe, expect, it } from "vitest";

import { CONSOLE_NAV } from "@/components/platform/console-nav";
import { ENABLED_SECTIONS } from "./sections";

describe("console menu", () => {
  it("every main menu section is switched on (a built page with no menu link is invisible)", () => {
    for (const item of CONSOLE_NAV) expect(ENABLED_SECTIONS, item.href).toContain(item.href);
  });
});
