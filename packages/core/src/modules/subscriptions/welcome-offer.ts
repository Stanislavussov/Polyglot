import type { PlanLimitConfig } from "../../ports/settings.port.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan, User } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { localDayBounds } from "../momentum/momentum.math.js";
import { decidePurchase } from "./purchase.js";
import { TRIAL_PLAN } from "./trial.js";

/** Off the first month only; the next one costs the full price (owner, 2026-12-26). */
export const WELCOME_OFFER_PERCENT = 50;
/** Whoever finishes onboarding a minute before midnight still gets the time to decide. */
const SHORTEST_OFFER_MS = 2 * 60 * 60 * 1000;

export interface WelcomeOffer {
  plan: SubscriptionPlan;
  label: string;
  firstMonthCents: number;
  fullPriceCents: number;
  endsAt: Date;
}

export interface WelcomeOfferInput {
  user: Pick<User, "onboardedAt" | "subscriptionPlan" | "audienceGroup">;
  active: Pick<Subscription, "provider"> | null;
  catalog: PlanLimitConfig[];
  timezone: string;
  now: Date;
}

/**
 * The plan of the trial week for half the price, until the day the learner finished onboarding is over where they live.
 * The deadline is a real one: nothing renews it, and the checkout asks this same function.
 */
export function welcomeOffer({ user, active, catalog, timezone, now }: WelcomeOfferInput): WelcomeOffer | null {
  if (!user.onboardedAt || isUnlimitedRole(user.audienceGroup)) return null;
  const midnight = localDayBounds(timezone, user.onboardedAt).end.getTime();
  const endsAt = new Date(Math.max(midnight, user.onboardedAt.getTime() + SHORTEST_OFFER_MS));
  if (now >= endsAt) return null;
  const decision = decidePurchase(catalog, user.subscriptionPlan, active, TRIAL_PLAN);
  if (!decision.ok) return null;
  const { name, label, priceUsdCents } = decision.plan;
  return {
    plan: name,
    label,
    firstMonthCents: Math.round((priceUsdCents * (100 - WELCOME_OFFER_PERCENT)) / 100),
    fullPriceCents: priceUsdCents,
    endsAt,
  };
}
