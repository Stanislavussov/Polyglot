import { errorFields, logEvent } from "../../observability/events.js";
import type { PaymentPort } from "../../ports/payment.port.js";
import type { Subscription, SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { addOneMonth, grantPaidPeriod, type SubscriptionUserUpdater } from "./grant.js";
import { UNBILLED_PROVIDERS } from "./trial.js";

export { addOneMonth, grantPaidPeriod, type SubscriptionUserUpdater } from "./grant.js";

export interface SubscriptionServiceDeps {
  payment: PaymentPort;
  subscriptions: SubscriptionRepository;
  users: SubscriptionUserUpdater;
}

export interface ActivationResult {
  ok: boolean;
  url?: string;
  currentPeriodEnd?: Date;
}

export interface RenewalSweepResult {
  renewed: number;
  expired: number;
  /** Not settled yet: the bank is thinking, or a refused card gets another night. The plan stays. */
  waiting: number;
  /** Something broke on the way; the plan stays and the next sweep tries again. */
  failed: number;
}

type RenewalOutcome = keyof RenewalSweepResult | "unchanged";

/**
 * Close a period out: expire the row, and point the user at whatever active
 * subscription still covers them (a concurrent upgrade, say), else free — leaving
 * the pointer alone would keep serving the expired row's plan.
 */
async function expireAndDowngrade(
  deps: Pick<SubscriptionServiceDeps, "subscriptions" | "users">,
  sub: Subscription,
): Promise<void> {
  await deps.subscriptions.withPlanLock(sub.userId, async () => {
    await deps.subscriptions.updateStatus(sub.id, "expired");
    const remaining = await deps.subscriptions.findActiveByUser(sub.userId);
    await deps.users.updateSubscriptionPlan(sub.userId, remaining ? remaining.plan : "free");
  });
}

/**
 * Subscription lifecycle service — provider-agnostic orchestration over the
 * PaymentPort, the subscriptions ledger, and the user's plan pointer.
 */
export function createSubscriptionService(deps: SubscriptionServiceDeps) {
  async function renewOne(id: number, now: Date): Promise<RenewalOutcome> {
    // Read again: the list is as old as the sweep, and an upgrade or a notification may have settled this row since.
    const sub = await deps.subscriptions.findById(id);
    if (sub?.status !== "active" || sub.currentPeriodEnd > now) return "unchanged";

    // A trial, a progress reward and a given plan were never billed, so there is no provider to ask. The mock
    // answers `paid: true` to every query and would turn each of them into a free plan for life.
    // The provider would charge the saved card, so a switched-off renewal must never reach it either.
    if (UNBILLED_PROVIDERS.includes(sub.provider) || sub.renewalCanceledAt) {
      await expireAndDowngrade(deps, sub);
      return "expired";
    }
    const result = await deps.payment.verifyRenewal(
      {
        id: sub.id,
        userId: sub.userId,
        plan: sub.plan,
        provider: sub.provider,
        externalId: sub.externalId,
        currentPeriodEnd: sub.currentPeriodEnd,
      },
      now,
    );
    if (result.paid) {
      await deps.subscriptions.extend(sub.id, result.periodEnd ?? addOneMonth(now));
      return "renewed";
    }
    if (result.retry) return "waiting";
    await expireAndDowngrade(deps, sub);
    return "expired";
  }

  return {
    /** Run checkout and, on success, upgrade the user's plan + open a subscription period. */
    async activate(userId: number, plan: SubscriptionPlan, now = new Date()): Promise<ActivationResult> {
      const checkout = await deps.payment.createCheckout(userId, plan);
      if (!checkout.ok) {
        return { ok: false, url: checkout.url };
      }
      const { currentPeriodEnd } = await deps.subscriptions.withPlanLock(userId, () =>
        grantPaidPeriod(deps, { userId, plan, provider: "mock", externalId: checkout.externalId ?? null }, now),
      );
      return { ok: true, currentPeriodEnd };
    },

    /**
     * Sweep expired subscriptions: verify renewal with the provider; extend on
     * payment, otherwise expire the row and downgrade the user to free.
     */
    async processRenewals(now = new Date()): Promise<RenewalSweepResult> {
      const tally: RenewalSweepResult = { renewed: 0, expired: 0, waiting: 0, failed: 0 };
      for (const { id, provider } of await deps.subscriptions.findExpired(now)) {
        let outcome: RenewalOutcome;
        try {
          outcome = await renewOne(id, now);
        } catch (error) {
          // One customer's failure must not decide for the rows after it.
          logEvent("subscription.renewal_failed", { subscriptionId: id, provider, ...errorFields(error) }, "error");
          outcome = "failed";
        }
        if (outcome !== "unchanged") tally[outcome] += 1;
      }
      return tally;
    },

    /**
     * Close out one trial row the caller already holds. The trial-lifecycle
     * sweep owns the closing message, and it must not depend on whether the
     * nightly renewal sweep happened to reach the row first — so both paths end
     * a trial the same way, and doing it twice is harmless.
     */
    async endTrial(sub: Subscription): Promise<void> {
      if (sub.status === "active") {
        await expireAndDowngrade(deps, sub);
      }
    },
  };
}

export type SubscriptionService = ReturnType<typeof createSubscriptionService>;
