import type { TestAccountStart } from "../../ports/test-account.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { addOneMonth } from "./grant.js";
import { addDays, GIFT_PROVIDER, TRIAL_DAYS, TRIAL_PLAN, TRIAL_PROVIDER } from "./trial.js";

const FREE_PLAN = "free";
/** Longer than the trial sweep looks back, so nobody is told that a week they never had is over. */
const SPENT_TRIAL_AGE_DAYS = 60;

/**
 * A test account's start on `plan` that lasts. The plan alone would not: onboarding gives every newcomer a week of
 * Pro, unless they hold a period already or have had their week. So Free begins with the week spent, any other plan
 * as a given one, which no payment provider is ever asked about.
 */
export function startOnPlan(plan: SubscriptionPlan, now: Date): TestAccountStart {
  if (plan !== FREE_PLAN) {
    return { plan, period: { plan, provider: GIFT_PROVIDER, status: "active", currentPeriodEnd: addOneMonth(now) } };
  }
  const createdAt = addDays(now, -SPENT_TRIAL_AGE_DAYS - TRIAL_DAYS);
  return {
    plan,
    period: {
      plan: TRIAL_PLAN,
      provider: TRIAL_PROVIDER,
      status: "expired",
      createdAt,
      currentPeriodEnd: addDays(createdAt, TRIAL_DAYS),
    },
  };
}
