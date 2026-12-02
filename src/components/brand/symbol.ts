/**
 * The "Talaan" symbol: a P drawn from the ruled lines of a ledger, with one gold square marking
 * a checked entry (docs/brand/talaan.md). Built on a 10-unit grid, so it stays crisp at 16 px.
 * Shared by the logo, the browser icon and the sharing image.
 */
export const SYMBOL_VIEWBOX = "0 0 40 49";
/** The P, with its counter cut out (fill-rule evenodd). */
export const SYMBOL_P = "M0 0H40V28.5H10V49H0Z M10 10V18.5H30V10Z";
/** The checked entry. */
export const SYMBOL_SQUARE = { x: 30, y: 39, width: 10, height: 10 } as const;

export const BRAND_COLOURS = {
  green: "#1E5B3F",
  gold: "#B07D2B",
  darkText: "#18221E",
  paper: "#F5F3EC",
  darkBackground: "#18221E",
} as const;
