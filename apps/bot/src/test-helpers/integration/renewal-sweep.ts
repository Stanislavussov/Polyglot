import { subscriptionRepository, userRepository } from "@polyglot/adapter-db";
import { createSubscriptionService, type RenewalSweepResult, type SubscriptionRepository } from "@polyglot/core";
import { renewalPaymentPort } from "../../payment.js";

/**
 * The bot's nightly renewal, as the scheduler wires it, on the night `at`. Narrowed to the named users: the real
 * sweep reads every due row, and parallel tests keep theirs in the same database.
 */
export async function sweepRenewals(
  userIds: number | readonly number[],
  { at, env = {}, mock }: { at?: Date; env?: NodeJS.ProcessEnv; mock?: string } = {},
): Promise<RenewalSweepResult> {
  const mine = new Set(typeof userIds === "number" ? [userIds] : userIds);
  const subscriptions: SubscriptionRepository = Object.assign(
    Object.create(subscriptionRepository) as SubscriptionRepository,
    {
      findExpired: async (now: Date) =>
        (await subscriptionRepository.findExpired(now)).filter((sub) => mine.has(sub.userId)),
    },
  );
  return createSubscriptionService({
    payment: renewalPaymentPort(mock, env),
    subscriptions,
    users: userRepository,
  }).processRenewals(at);
}
