import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { FEATURES, type FeatureKey } from "@/domain/marketing/content";
import { cn } from "@/lib/utils";
import { FEATURE_ICONS } from "./feature-icons";

const feature = (k: FeatureKey) => FEATURES.find((f) => f.key === k)!;

/** Sample reminder rows: how far ahead each lease gets its warning (decorative). */
function ReminderArt() {
  return (
    <div aria-hidden className="mt-8 border-t">
      {[
        ["180 days", "Warehouse 4", "w-[90%]"],
        ["60 days", "Unit 2B", "w-[60%]"],
        ["30 days", "Tower A · 1203", "w-[35%]"],
        ["7 days", "Shop 3", "w-[12%]"],
      ].map(([d, u, w]) => (
        <div key={d} className="flex items-center gap-4 border-b py-2.5">
          <span className="text-muted-foreground w-20 shrink-0 text-sm tabular-nums">{d}</span>
          <span className="relative h-7 flex-1">
            <span className={cn("bg-primary-soft absolute inset-y-0 left-0", w)} />
            <span className="relative flex h-full items-center px-2 text-sm font-medium">{u}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

const ROWS: FeatureKey[] = ["calendar", "rent", "payments", "import", "reports", "privacy"];

/**
 * The feature list on the home page, laid out like a ledger: the main feature (reminders) with
 * its drawing, then the rest as ruled rows.
 */
export function FeatureBento() {
  const main = feature("reminders");
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
      <div>
        <h3 className="text-2xl font-semibold sm:text-3xl">{main.title}</h3>
        <p className="text-muted-foreground mt-3 text-lg">{main.summary}</p>
        <ReminderArt />
      </div>
      <div>
        <ul className="border-t">
          {ROWS.map((k) => {
            const f = feature(k);
            const Icon = FEATURE_ICONS[k];
            return (
              <li key={k} className="grid grid-cols-[2rem_1fr] gap-x-3 border-b py-5">
                <Icon className="text-primary mt-1 size-5" aria-hidden />
                <div>
                  <h3 className="text-lg font-semibold">{f.title}</h3>
                  <p className="text-muted-foreground mt-1">{f.summary}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <Link
          href="/product"
          className="text-primary mt-6 inline-flex min-h-10 items-center gap-2 font-semibold underline-offset-4 hover:underline"
        >
          See every feature <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
