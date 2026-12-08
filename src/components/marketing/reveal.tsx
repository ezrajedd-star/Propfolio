import type { ReactNode } from "react";

/**
 * A plain wrapper for website content. It used to fade content in on scroll; that made every page
 * feel like a template, so content now simply shows. Kept so pages keep their layout wrappers.
 * `delay` is accepted and ignored.
 */
export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return <div className={className}>{children}</div>;
}
