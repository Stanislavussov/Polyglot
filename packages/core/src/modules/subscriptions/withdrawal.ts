import { errorFields, logEvent } from "../../observability/events.js";
import type { HostedPaymentProvider } from "../../ports/payment.port.js";
import type { Payment, PaymentRepository } from "../../ports/payment.repository.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import type { Withdrawal, WithdrawalRepository } from "../../ports/withdrawal.repository.js";
import { isSupported, type SupportedLang, t } from "../i18n/index.js";
import type { GrantDeps } from "./grant.js";
import { formatPlanPrice } from "./plan-price.js";
import { UNBILLED_PROVIDERS } from "./trial.js";
import { fourteenDaysAfter, oldestWithdrawable, sellerDate } from "./withdrawal-period.js";

/** The refund made right after the request gets this long before the sweep repeats it. */
const RETRY_AFTER_MS = 10 * 60 * 1000;

export interface WithdrawalDeps extends GrantDeps {
  provider: Pick<HostedPaymentProvider, "name" | "refund">;
  payments: PaymentRepository;
  withdrawals: WithdrawalRepository;
  labelOf(plan: SubscriptionPlan): Promise<string>;
  now?: () => Date;
  /** Told once about every new withdrawal, after the ledger holds it. Must not throw. */
  onWithdrawn?(withdrawal: Withdrawal): void;
}

/** A purchase the customer may still withdraw from. */
export interface WithdrawalOffer {
  paymentId: number;
  plan: SubscriptionPlan;
  amountMinor: number;
  chargeId: string;
  paidAt: Date;
  /** The last day of the 14, as promised in the terms. */
  until: Date;
  /** The address known from the payment; the customer may give another. */
  email: string | null;
}

export interface WithdrawInput {
  userId: number;
  paymentId: number;
  name: string;
  email: string;
  lang: string;
}

/**
 * Leaving a contract within 14 days of buying: all the money goes back, whatever was used, and the plan is what it was
 * before the purchase.
 */
export function createWithdrawalService(deps: WithdrawalDeps) {
  const now = deps.now ?? (() => new Date());

  /** A purchase another one was built on: its days were counted there, so the newer one has to go first. */
  async function isBuiltOn(subscriptionId: number): Promise<boolean> {
    return (await deps.subscriptions.findReplacements(subscriptionId)).some((sub) => sub.status !== "withdrawn");
  }

  async function mayWithdraw(payment: Payment): Promise<boolean> {
    if (payment.provider !== deps.provider.name || payment.status !== "paid" || !payment.paidAt) return false;
    // A renewal goes on with the same contract; it is not a new purchase.
    if (payment.renewsFrom || payment.withdrawalId !== null) return false;
    if (payment.paidAt < oldestWithdrawable(now())) return false;
    return payment.subscriptionId === null || !(await isBuiltOn(payment.subscriptionId));
  }

  /** Gives back the period that the purchase closed, for the days it still had. */
  async function restoreReplaced(sub: Subscription, paidAt: Date): Promise<void> {
    const before = sub.replacesId === null ? null : await deps.subscriptions.findById(sub.replacesId);
    if (before?.status !== "canceled") return;
    // Days of another paid plan were counted into the price, so they come back whole. Everything else ran on meanwhile.
    const counted = !UNBILLED_PROVIDERS.includes(before.provider) && before.plan !== sub.plan;
    const end = counted
      ? new Date(now().getTime() + before.currentPeriodEnd.getTime() - paidAt.getTime())
      : before.currentPeriodEnd;
    if (end <= now()) return;
    await deps.subscriptions.updateStatus(before.id, "active");
    if (counted) await deps.subscriptions.extend(before.id, end);
    // Whoever turned the monthly charge off since must not find it on again.
    if (sub.renewalCanceledAt && !before.renewalCanceledAt) {
      await deps.subscriptions.setRenewalCanceledAt(before.id, sub.renewalCanceledAt);
    }
  }

  async function endContract(payment: Payment): Promise<void> {
    const sub = payment.subscriptionId === null ? null : await deps.subscriptions.findById(payment.subscriptionId);
    if (!sub) return;
    await deps.subscriptions.updateStatus(sub.id, "withdrawn");
    if (sub.status !== "active") return;
    await restoreReplaced(sub, payment.paidAt ?? payment.createdAt);
    const running = await deps.subscriptions.findActiveByUser(payment.userId);
    await deps.users.updateSubscriptionPlan(payment.userId, running?.plan ?? "free");
  }

  async function payBack(payment: Payment): Promise<void> {
    const about = { paymentId: payment.id, userId: payment.userId };
    try {
      await deps.provider.refund(payment.chargeId, { amountMinor: payment.amountMinor, currency: payment.currency });
      await deps.payments.markRefunded(payment.id, now());
      logEvent("payment.refunded", about);
    } catch (error) {
      // Owed within 14 days: the sweep tries again, and the error tells a person.
      logEvent("payment.refund_failed", { ...about, ...errorFields(error) }, "error");
    }
  }

  return {
    async withdrawable(userId: number): Promise<WithdrawalOffer[]> {
      const offers: WithdrawalOffer[] = [];
      for (const payment of await deps.payments.findPaidByUser(userId, oldestWithdrawable(now()))) {
        if (!payment.paidAt || !(await mayWithdraw(payment))) continue;
        offers.push({
          paymentId: payment.id,
          plan: payment.plan,
          amountMinor: payment.amountMinor,
          chargeId: payment.chargeId,
          paidAt: payment.paidAt,
          until: fourteenDaysAfter(payment.paidAt),
          email: payment.email,
        });
      }
      return offers;
    },

    /** The customer's confirmed statement; `null` when there is nothing of theirs to withdraw from. Safe to repeat. */
    async withdraw(input: WithdrawInput): Promise<Withdrawal | null> {
      const lang: SupportedLang = isSupported(input.lang) ? input.lang : "en";
      const asked = await deps.payments.findById(input.paymentId);
      if (!asked || asked.userId !== input.userId) return null;
      const label = await deps.labelOf(asked.plan);

      const done = await deps.subscriptions.withPlanLock(input.userId, async () => {
        const known = await deps.withdrawals.findByPayment(input.paymentId);
        if (known) return { withdrawal: known, owed: [] };
        const payment = await deps.payments.findById(input.paymentId);
        if (!payment?.paidAt || !(await mayWithdraw(payment))) return null;
        const withdrawal = await deps.withdrawals.create({
          userId: input.userId,
          paymentId: payment.id,
          name: input.name,
          email: input.email,
          statement: t("web.plan.withdraw.statement", lang, {
            plan: label,
            order: payment.chargeId,
            date: sellerDate(payment.paidAt, lang),
            price: formatPlanPrice(payment.amountMinor),
          }),
          createdAt: now(),
        });
        const owed = await deps.payments.markWithdrawn(payment, withdrawal.id);
        await endContract(payment);
        return { withdrawal, owed };
      });
      if (!done) return null;
      if (done.owed.length > 0) {
        logEvent("payment.withdrawn", { paymentId: input.paymentId, userId: input.userId });
        deps.onWithdrawn?.(done.withdrawal);
        // Not awaited: the statement is valid the moment it is stored, whatever the gateway answers.
        void Promise.all(done.owed.map(payBack));
      }
      return done.withdrawal;
    },

    /** Money that is owed back and was not accepted by the gateway the first time. */
    async payBackDue(): Promise<void> {
      for (const payment of await deps.payments.findRefundsDue(new Date(now().getTime() - RETRY_AFTER_MS))) {
        if (payment.provider === deps.provider.name) await payBack(payment);
      }
    },
  };
}

export type WithdrawalService = ReturnType<typeof createWithdrawalService>;
