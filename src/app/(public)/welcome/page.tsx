import { ArrowRight, Quote } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FeatureBento } from "@/components/marketing/bento";
import { CtaBand } from "@/components/marketing/cta-band";
import { FaqList } from "@/components/marketing/faq-list";
import { PlanCards } from "@/components/marketing/plan-cards";
import { ProductPreview } from "@/components/marketing/product-preview";
import { Eyebrow, PlaceholderBadge, Section } from "@/components/marketing/section";
import { Button } from "@/components/ui/button";
import {
  FAQ,
  HOW_IT_WORKS,
  SEGMENTS,
  SHOW_ON_SITE,
  STORIES,
  VALUE_PROPOSITION as V,
} from "@/domain/marketing/content";
import { SEGMENT_PAGES } from "@/domain/marketing/pages";
import { PLANS, PLAN_CONFIG } from "@/domain/plans/plans";
import { UNIT_TYPE_REMINDER_DEFAULTS } from "@/domain/reminders/config";

/** "180, 120, 90, 60 and 30 days" */
function daysList(days: number[]): string {
  if (days.length < 2) return `${days.join("")} days`;
  return `${days.slice(0, -1).join(", ")} and ${days.at(-1)} days`;
}

export const metadata: Metadata = {
  title: { absolute: "Propfolio · Never miss a lease renewal again" },
  description: V.subhead,
};

/** The website's home page, shown at "/" to anyone not signed in. */
/** What search engines show about the product (prices from the plan configuration). */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Propfolio",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web browser",
  description: V.subhead,
  offers: PLANS.map((p) => ({
    "@type": "Offer",
    name: PLAN_CONFIG[p].label,
    price: PLAN_CONFIG[p].pricePerMonth,
    priceCurrency: "PHP",
  })),
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // Our own constant data, not user input.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      {/* Hero: the promise, the action, and the product */}
      <section className="border-b px-4 pt-12 pb-16 sm:pt-20">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <Eyebrow>{V.eyebrow}</Eyebrow>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
              {V.headline}
            </h1>
            <p className="text-muted-foreground mt-5 max-w-xl text-lg sm:text-xl">{V.subhead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/signup">
                  {V.primaryCta} <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/contact#demo">{V.secondaryCta}</Link>
              </Button>
            </div>
            <p className="text-muted-foreground mt-6">{V.proof.join(" · ")}</p>
          </div>
          <ProductPreview />
        </div>
      </section>

      {/* The problem, in one line */}
      <Section
        eyebrow="Why Propfolio"
        title="Spreadsheets don't send reminders."
        lead="A missed renewal means a vacant unit, a lost tenant or rent left at last year's rate. Propfolio watches every lease for you and tells your team in time to act."
        center
      >
        <FeatureBento />
      </Section>

      {/* How it works */}
      <Section
        className="bg-muted/40"
        eyebrow="How it works"
        title="Three steps, most of them done for you."
        lead="Nothing to install and no training course. If you can use a spreadsheet, you can use Propfolio."
      >
        <ol className="grid border-t md:grid-cols-3">
          {HOW_IT_WORKS.map((s) => (
            <li
              key={s.step}
              className="border-b py-6 md:border-b-0 md:border-l md:px-6 md:first:border-l-0 md:first:pl-0"
            >
              <span className="text-primary font-serif text-5xl font-semibold tabular-nums">
                {s.step}
              </span>
              <h3 className="mt-3 text-xl font-semibold">{s.title}</h3>
              <p className="text-muted-foreground mt-2">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Who it's for */}
      <Section
        eyebrow="Who it's for"
        title="A warehouse needs more warning than an apartment."
        lead="Propfolio sets reminder lead times by property type, so each lease gets the warning it needs. You can change them for any unit."
      >
        <ul className="border-t">
          {SEGMENTS.map((seg, i) => {
            const page = SEGMENT_PAGES[i]!;
            const days = UNIT_TYPE_REMINDER_DEFAULTS[page.unitType]!.leadDays;
            return (
              <li key={seg.title} className="border-b">
                <Link
                  href={`/for/${page.slug}`}
                  className="group hover:bg-card grid gap-2 py-6 transition-colors md:grid-cols-[1fr_1.3fr_auto] md:items-center md:gap-8 md:px-4"
                >
                  <h3 className="text-xl font-semibold">{seg.title}</h3>
                  <div>
                    <p className="text-muted-foreground">{seg.text}</p>
                    <p className="mt-1 font-medium">Reminders {daysList(days)} before the end</p>
                  </div>
                  <span className="text-primary inline-flex items-center gap-1 font-semibold group-hover:underline">
                    Learn more
                    <span className="sr-only"> about {seg.title.toLowerCase()} leases</span>
                    <ArrowRight className="size-4" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      {/* Customer stories: hidden until real ones are supplied (SHOW_ON_SITE). */}
      {SHOW_ON_SITE.customerStories ? (
        <Section
          className="bg-muted/40"
          eyebrow="Customer stories"
          title="Lessors who stopped chasing dates."
        >
          <div className="grid gap-4 md:grid-cols-3">
            {STORIES.map((s) => (
              <figure key={s.slug} className="bg-card flex h-full flex-col rounded-lg border p-6">
                <div className="mb-3 flex items-center justify-between">
                  <Quote className="text-primary size-6" aria-hidden />
                  {s.placeholder ? <PlaceholderBadge /> : null}
                </div>
                <blockquote className="flex-1 text-lg">{s.quote}</blockquote>
                <figcaption className="text-muted-foreground mt-4">
                  <span className="text-foreground font-semibold">{s.company}</span>
                  <br />
                  {s.segment}
                </figcaption>
              </figure>
            ))}
          </div>
          <Link
            href="/customers"
            className="text-primary mt-6 inline-flex min-h-10 items-center gap-2 font-semibold underline-offset-4 hover:underline"
          >
            Read the stories <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Section>
      ) : null}

      {/* Pricing teaser */}
      <Section
        eyebrow="Pricing"
        title="Start free. Upgrade when you grow."
        lead="Prices in Philippine pesos, billed monthly. Cancel any time."
        center
      >
        <PlanCards />
        <p className="mt-6 text-center">
          <Link
            href="/pricing"
            className="text-primary inline-flex min-h-10 items-center gap-2 font-semibold underline-offset-4 hover:underline"
          >
            Compare plans in detail <ArrowRight className="size-4" aria-hidden />
          </Link>
        </p>
      </Section>

      {/* FAQ */}
      <Section eyebrow="Questions" title="What people ask before they start" className="pt-0">
        <div className="max-w-3xl">
          <FaqList items={FAQ.filter((_, i) => [0, 1, 3, 4, 7].includes(i))} />
          <Link
            href="/help"
            className="text-primary mt-6 inline-flex min-h-10 items-center gap-2 font-semibold underline-offset-4 hover:underline"
          >
            More answers in the Help centre <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
