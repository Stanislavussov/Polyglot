import type { SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { UNBILLED_PROVIDERS } from "./trial.js";

export interface AssignPlanDeps<User> {
  subscriptions: Pick<SubscriptionRepository, "withPlanLock" | "findActiveByUser" | "changePlan" | "updateStatus">;
  users: { updateSubscriptionPlan(userId: number, plan: SubscriptionPlan): Promise<User> };
}

/**
 * An admin puts somebody on a plan. Whoever pays by card goes on paying, from the next renewal at the price of the new
 * plan (owner, 2026-12-26); a plan with no price leaves nothing to charge, so the paid period is closed.
 */
export function assignPlan<User>(
  deps: AssignPlanDeps<User>,
  userId: number,
  plan: { name: SubscriptionPlan; priceUsdCents: number | null },
): Promise<User> {
  return deps.subscriptions.withPlanLock(userId, async () => {
    const running = await deps.subscriptions.findActiveByUser(userId);
    if (running && !UNBILLED_PROVIDERS.includes(running.provider)) {
      if (plan.priceUsdCents) await deps.subscriptions.changePlan(running.id, plan.name);
      else await deps.subscriptions.updateStatus(running.id, "canceled");
    }
    return deps.users.updateSubscriptionPlan(userId, plan.name);
  });
}
