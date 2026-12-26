/**
 * Spec — half the price for whoever buys on their first day:
 *
 * 1. The plan of the trial week, its first month at half the catalogue price; the full price stands beside it.
 * 2. It ends at midnight of the day onboarding was finished, where the learner lives, but never sooner than in two hours.
 * 3. No offer: before onboarding, for accounts older than the date of it, once Pro is paid for, when Pro is not on sale,
 *    for an admin or a tester, who has everything already.
 */
import { describe, expect, it } from "vitest";
import type { PlanLimitConfig } from "../../ports/settings.port.js";
import { TRIAL_PROVIDER } from "./trial.js";
import { type WelcomeOfferInput, welcomeOffer } from "./welcome-offer.js";

const plan = (name: string, priceUsdCents: number | null): PlanLimitConfig => ({
  name,
  label: name,
  translationLimit: null,
  creditCost: 0,
  videoLimit: null,
  videoWindow: "monthly",
  mentorDailyLimit: null,
  grammarCheckDailyLimit: null,
  priceUsdCents,
  isActive: true,
  isDefault: false,
});
const CATALOG = [plan("free", null), plan("plus", 500), plan("pro", 1000)];

const offer = ({ user, ...rest }: Partial<Omit<WelcomeOfferInput, "user">> & { user?: object } = {}) =>
  welcomeOffer({
    user: { onboardedAt: new Date("2026-12-26T10:00:00Z"), subscriptionPlan: "pro", audienceGroup: "product", ...user },
    active: { provider: TRIAL_PROVIDER },
    catalog: CATALOG,
    timezone: "Europe/Prague",
    now: new Date("2026-12-26T10:05:00Z"),
    ...rest,
  });

describe("the welcome offer", () => {
  it("sells the first month of Pro for half the price until the learner's midnight", () => {
    expect(offer()).toEqual({
      plan: "pro",
      label: "pro",
      firstMonthCents: 500,
      fullPriceCents: 1000,
      endsAt: new Date("2026-12-26T23:00:00Z"),
    });
  });

  it("ends when it says it does", () => {
    expect(offer({ now: new Date("2026-12-26T22:59:59Z") })).not.toBeNull();
    expect(offer({ now: new Date("2026-12-26T23:00:00Z") })).toBeNull();
  });

  it("leaves two hours to someone who finished just before midnight", () => {
    const onboardedAt = new Date("2026-12-26T22:58:00Z");
    expect(offer({ user: { onboardedAt }, now: onboardedAt })?.endsAt).toEqual(new Date("2026-12-27T00:58:00Z"));
  });

  it("is made to a learner without the trial too", () => {
    expect(offer({ user: { subscriptionPlan: "free" }, active: null })?.firstMonthCents).toBe(500);
  });

  it.each([
    ["before onboarding", { user: { onboardedAt: null } }],
    ["for an old account with no date", { user: { onboardedAt: undefined } }],
    ["once Pro is paid for", { active: { provider: "comgate" } }],
    ["while Pro is not on sale", { catalog: [plan("plus", 500)] }],
    ["for a tester", { user: { audienceGroup: "tester" } }],
  ])("is not made %s", (_when, input) => {
    expect(offer(input)).toBeNull();
  });
});
