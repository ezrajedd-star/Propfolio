import { PLAN_CONFIG, PRICED_PLANS, type PlanName } from "@/domain/plans/plans";

export type PlanRecommendation =
  | { kind: "plan"; plan: PlanName; reason: string }
  /** A team, or beyond the largest priced plan: Enterprise, talk to us. */
  | { kind: "contact"; reason: string };

/**
 * The smallest plan that fits a portfolio, for the website's plan picker. Uses the same limits
 * the app enforces. Needing paid features (payments, reports, documents) is a separate choice the
 * picker shows as a tick box. A team (more than one person) is Enterprise: talk to us.
 */
export function recommendPlan(
  units: number,
  users: number,
  needs: { payments?: boolean; team?: boolean } = {},
): PlanRecommendation {
  const u = Math.max(1, Math.floor(units));
  const p = Math.max(1, Math.floor(users));
  if (needs.team || p > 1) {
    return {
      kind: "contact",
      reason:
        "More than one person signing in is our Enterprise plan: talk to us and we'll plan it with you.",
    };
  }
  const minimum: PlanName = needs.payments ? "PRO" : "FREE";
  for (const plan of PRICED_PLANS.slice(PRICED_PLANS.indexOf(minimum))) {
    if (u <= PLAN_CONFIG[plan].units) {
      return { kind: "plan", plan, reason: reasonFor(plan, u, minimum) };
    }
  }
  return {
    kind: "contact",
    reason: `More than ${PLAN_CONFIG.PREMIUM.units} units is our Enterprise plan: talk to us and we'll plan it with you.`,
  };
}

function reasonFor(plan: PlanName, units: number, minimum: PlanName): string {
  const c = PLAN_CONFIG[plan];
  if (plan === minimum && plan === "PRO" && units <= PLAN_CONFIG.FREE.units) {
    return "Payments, the overdue list and reports start on Pro.";
  }
  return `${units} ${units === 1 ? "unit fits" : "units fit"} in ${c.label}: up to ${c.units} units.`;
}
