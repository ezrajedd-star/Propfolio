import { ImageResponse } from "next/og";

import { BRAND_COLOURS, SYMBOL_P, SYMBOL_SQUARE, SYMBOL_VIEWBOX } from "@/components/brand/symbol";

/** The icon a phone shows when Propfolio is added to the home screen. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_COLOURS.green,
      }}
    >
      <svg viewBox={SYMBOL_VIEWBOX} width={86} height={105}>
        <path d={SYMBOL_P} fill="#FFFFFF" fillRule="evenodd" />
        <rect {...SYMBOL_SQUARE} fill={BRAND_COLOURS.gold} />
      </svg>
    </div>,
    size,
  );
}
