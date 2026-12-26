import type { Money } from "../../ports/payment.port.js";
import type { PlanLimitConfig, SettingsPort } from "../../ports/settings.port.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { PLAN_CURRENCY } from "./plan-price.js";
import { GIFT_PROVIDER, isTrial } from "./trial.js";

export type PricedPlan = PlanLimitConfig & { priceUsdCents: number };

/** What a plan costs a month: the catalog's price is what the page shows, so it is what the card is charged. */
export function catalogPrice(settings: Pick<SettingsPort, "getPlanLimits">) {
  return async (plan: SubscriptionPlan): Promise<Money | null> => {
    const cents = (await settings.getPlanLimits()).find((row) => row.name === plan)?.priceUsdCents;
    return cents ? { amountMinor: cents, currency: PLAN_CURRENCY } : null;
  };
}

/** What a plan is called for people; its own id while the catalog does not know it. */
export function planLabels(settings: Pick<SettingsPort, "getPlanLimits">) {
  return async (plan: SubscriptionPlan): Promise<string> =>
    (await settings.getPlanLimits()).find((row) => row.name === plan)?.label ?? plan;
}

/** The plans on sale, cheapest first — the one ladder every channel sells. */
export function purchasableLadder(catalog: PlanLimitConfig[]): PricedPlan[] {
  return catalog
    .filter((plan): plan is PricedPlan => plan.isActive && plan.priceUsdCents !== null)
    .sort((a, b) => a.priceUsdCents - b.priceUsdCents);
}

/**
 * What the user pays for now, so that every dearer plan is on offer; a trial or an unpriced plan counts as 0.
 * A given plan counts a cent under its price: it may be bought (the paid month begins where the gift ends),
 * while a cheaper one would only take the gift away.
 */
export function paidPlanPrice(
  catalog: PlanLimitConfig[],
  currentPlan: SubscriptionPlan,
  active: Pick<Subscription, "provider"> | null,
): number {
  if (active && isTrial(active)) return 0;
  const price = catalog.find((plan) => plan.name === currentPlan)?.priceUsdCents ?? 0;
  return active?.provider === GIFT_PROVIDER ? Math.max(price - 1, 0) : price;
}

export type PurchaseDecision =
  | { ok: true; plan: PricedPlan }
  | { ok: false; reason: "not_for_sale" }
  | { ok: false; reason: "downgrade"; keptPlan: string };

/**
 * Whether `target` may be bought now. Buying cancels the running subscription
 * before opening the new period, so the same or a cheaper plan would pay to lose
 * the current one — downgrades belong at period end (tech-req 16 §4.3).
 */
export function decidePurchase(
  catalog: PlanLimitConfig[],
  currentPlan: SubscriptionPlan,
  active: Pick<Subscription, "provider"> | null,
  target: SubscriptionPlan,
): PurchaseDecision {
  const plan = purchasableLadder(catalog).find((candidate) => candidate.name === target);
  if (!plan) return { ok: false, reason: "not_for_sale" };
  if (paidPlanPrice(catalog, currentPlan, active) < plan.priceUsdCents) return { ok: true, plan };
  const kept = catalog.find((candidate) => candidate.name === currentPlan);
  return { ok: false, reason: "downgrade", keptPlan: kept?.label ?? currentPlan };
}
