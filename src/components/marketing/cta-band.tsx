import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { VALUE_PROPOSITION } from "@/domain/marketing/content";

/** The closing call to action on every page. */
export function CtaBand({
  title = "Stop tracking leases in spreadsheets.",
  text = VALUE_PROPOSITION.primaryNote,
}: {
  title?: string;
  text?: string;
}) {
  return (
    <section className="px-4 pb-20">
      <div className="bg-primary text-primary-foreground mx-auto grid max-w-6xl gap-8 rounded-lg px-6 py-12 sm:px-12 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
          <p className="mt-3 max-w-xl text-lg opacity-90">{text}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="lg" variant="secondary">
            <Link href="/signup">
              {VALUE_PROPOSITION.primaryCta} <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
          >
            <Link href="/contact#demo">{VALUE_PROPOSITION.secondaryCta}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
