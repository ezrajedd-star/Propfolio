import { SYMBOL_P, SYMBOL_SQUARE, SYMBOL_VIEWBOX } from "@/components/brand/symbol";
import { cn } from "@/lib/utils";

/**
 * The Propfolio logo ("Talaan"): the ledger P and the wordmark in IBM Plex Serif.
 * `reversed` for dark backgrounds (white P and wordmark, gold square kept).
 */
export function Logo({ className, reversed = false }: { className?: string; reversed?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2.5 font-serif text-xl font-semibold tracking-tight",
        reversed ? "text-white" : "text-foreground",
        className,
      )}
    >
      <LogoSymbol className="h-7 w-auto" reversed={reversed} />
      Propfolio
    </span>
  );
}

export function LogoSymbol({
  className,
  reversed = false,
}: {
  className?: string;
  reversed?: boolean;
}) {
  return (
    <svg viewBox={SYMBOL_VIEWBOX} className={className} aria-hidden focusable="false">
      <path
        d={SYMBOL_P}
        fillRule="evenodd"
        className={reversed ? "fill-white" : "fill-brand-green"}
      />
      <rect {...SYMBOL_SQUARE} className="fill-brand-gold" />
    </svg>
  );
}
