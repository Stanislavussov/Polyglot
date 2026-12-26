import { logEvent } from "../../observability/events.js";
import type {
  HostedPaymentProvider,
  Money,
  PaymentPort,
  RenewableSubscription,
  RenewalResult,
} from "../../ports/payment.port.js";
import type { Payment, PaymentRepository } from "../../ports/payment.repository.js";
import type { Subscription } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import { addOneMonth, type GrantDeps, grantPaidPeriod } from "./grant.js";
import { monthsBought, paidDaysWorth } from "./upgrade-credit.js";

export interface HostedCheckoutDeps extends GrantDeps {
  provider: HostedPaymentProvider;
  payments: PaymentRepository;
  /** What a plan costs on this channel; null = not for sale. */
  priceOf(plan: SubscriptionPlan): Promise<Money | null>;
  now?: () => Date;
  /** Told once about every charge that opened or extended a period, after the ledger holds it. Must not throw. */
  onPaid?(paymentId: number): void;
}

export interface StartCheckoutInput {
  userId: number;
  plan: SubscriptionPlan;
  /** Shown on the provider's page and the bank statement. */
  label: string;
  returnUrl: string;
  email?: string;
  lang?: string;
}

export interface PlanQuote {
  /** The full monthly price; every renewal costs this. */
  price: Money;
  /** Taken off the first charge for the paid days left on another plan. */
  creditMinor: number;
  payNowMinor: number;
}

export type StartCheckoutResult = { ok: true; url: string } | { ok: false };

export type SettleOutcome = "granted" | "already" | "pending" | "failed" | "unknown";

function samePrice(a: Money, b: Money): boolean {
  return a.amountMinor === b.amountMinor && a.currency.toUpperCase() === b.currency.toUpperCase();
}

function orderId(userId: number, now: Date): string {
  return `u${userId}-${now.getTime()}`;
}

/** Nights a refused card is tried before the plan ends; Comgate advises up to five attempts with a delay. */
const RENEWAL_ATTEMPTS = 5;
/** An attempt with no answer and no notification for this long never reached the bank. Shorter than the nightly gap. */
const UNANSWERED_MS = 12 * 60 * 60 * 1000;
const RENEWAL_ORDER = "renewal-";
/** A card cannot be charged nothing: when paid days are worth the whole price, this is asked and the rest becomes time. */
const MIN_CHARGE_MINOR = 100;

/**
 * One name per attempt at one period. A renewal row carries it as its charge id until the provider answers, so a
 * notification that comes before the answer, or instead of it, finds the row.
 */
function renewalOrderId(sub: RenewableSubscription, attempt: number): string {
  return `${RENEWAL_ORDER}${sub.id}-${Math.floor(sub.currentPeriodEnd.getTime() / 1000)}-${attempt}`;
}

const monthlyOf = (payment: Payment) => payment.monthlyAmountMinor ?? payment.amountMinor;
const isUnanswered = (payment: Payment) => payment.chargeId.startsWith(RENEWAL_ORDER);

const WAIT: RenewalResult = { paid: false, retry: true };
const refused = (refusals: number): RenewalResult => (refusals < RENEWAL_ATTEMPTS ? WAIT : { paid: false });
const renewed = (sub: RenewableSubscription): RenewalResult => ({
  paid: true,
  periodEnd: addOneMonth(sub.currentPeriodEnd),
});

type RenewalStep =
  | { kind: "known"; result: RenewalResult }
  | { kind: "ask"; chargeId: string; refusals: number }
  | { kind: "charge"; attempt: Payment; externalId: string; refusals: number };

/**
 * Selling through a redirect-and-notify card gateway, onto the shared ledger.
 * The provider adapter only talks HTTP; every money decision is made here.
 */
export function createHostedCheckoutService(deps: HostedCheckoutDeps) {
  const now = deps.now ?? (() => new Date());
  const provider = deps.provider;

  /** Whether the card will be charged again; `null` when this subscription has no renewal to switch. */
  function renewalOf(sub: Pick<Subscription, "provider" | "renewalCanceledAt"> | null): boolean | null {
    if (!provider.renews || sub?.provider !== provider.name) return null;
    return sub.renewalCanceledAt === null;
  }

  /** A notification may come before the charge id is stored, or instead of the answer: our order id ties the two. */
  async function adoptByOrder(chargeId: string, order: string): Promise<Payment | null> {
    const asked = await deps.payments.findByCharge(provider.name, order);
    if (!asked) return null;
    // The notification is unsigned, so only the provider's own record may say which order the charge belongs to.
    if ((await provider.fetchCharge(chargeId)).orderId !== order) return null;
    await deps.payments.setChargeId(asked.id, chargeId);
    return { ...asked, chargeId };
  }

  /** What the next month costs: the price last paid, or the catalog's once an admin has changed the plan. */
  async function renewalPrice(sub: Pick<Subscription, "id" | "plan">): Promise<Money | null> {
    const last = await deps.payments.findLastPaidForSubscription(sub.id);
    if (!last) return null;
    return last.plan === sub.plan ? { amountMinor: monthlyOf(last), currency: last.currency } : deps.priceOf(sub.plan);
  }

  /** Whether the customer already runs a dearer paid plan, which this money must not replace. */
  async function wouldDowngrade(payment: Payment): Promise<boolean> {
    const running = await deps.subscriptions.findActiveByUser(payment.userId);
    if (!running || running.provider !== provider.name || running.plan === payment.plan) return false;
    const price = await renewalPrice(running);
    return price !== null && price.amountMinor > monthlyOf(payment);
  }

  /** What the days already paid for on another plan are worth now. Free days are not money, so they do not count. */
  async function paidDaysLeft(userId: number, plan: SubscriptionPlan, currency: string): Promise<number> {
    const running = await deps.subscriptions.findActiveByUser(userId);
    if (!running || running.provider !== provider.name || running.plan === plan) return 0;
    const paid = await deps.payments.findLastPaidForSubscription(running.id);
    if (!paid || paid.currency !== currency) return 0;
    const freeUntil = await deps.subscriptions.findUnbilledEnd(userId);
    const from = new Date(Math.max(now().getTime(), freeUntil?.getTime() ?? 0));
    return paidDaysWorth(from, running.currentPeriodEnd, monthlyOf(paid));
  }

  /** The price of a plan for this customer, and how much of it their paid days cover. */
  async function quote(userId: number, plan: SubscriptionPlan): Promise<PlanQuote | null> {
    const price = await deps.priceOf(plan);
    if (!price) return null;
    const worth = await paidDaysLeft(userId, plan, price.currency);
    const creditMinor = Math.max(0, Math.min(worth, price.amountMinor - MIN_CHARGE_MINOR));
    return { price, creditMinor, payNowMinor: price.amountMinor - creditMinor };
  }

  /** Turns a claimed payment into the month it paid for; `false` when it opened none. Runs under the plan lock, in the claim's transaction. */
  async function openPaidMonth(payment: Payment): Promise<boolean> {
    const renewed = payment.renewsFrom && payment.subscriptionId ? payment.subscriptionId : null;
    const sub = renewed === null ? null : await deps.subscriptions.findById(renewed);
    if (sub?.status === "active" && payment.renewsFrom) {
      const end = addOneMonth(payment.renewsFrom);
      if (sub.currentPeriodEnd < end) await deps.subscriptions.extend(sub.id, end);
      return true;
    }
    // A bank may confirm a renewal after the customer withdrew: that money must not reopen the contract.
    if (sub?.status === "withdrawn" || (await wouldDowngrade(payment))) {
      logEvent("payment.refund_due", { paymentId: payment.id, userId: payment.userId, plan: payment.plan }, "error");
      return false;
    }
    const monthly = monthlyOf(payment);
    const worthNow = await paidDaysLeft(payment.userId, payment.plan, payment.currency);
    const opened = await grantPaidPeriod(
      deps,
      {
        userId: payment.userId,
        plan: payment.plan,
        provider: provider.name,
        // The card is saved by the first payment; a renewal's own id cannot be charged again.
        externalId: sub ? sub.externalId : payment.chargeId,
      },
      now(),
      monthsBought(monthly, monthly - payment.amountMinor, worthNow),
    );
    if (sub?.renewalCanceledAt) await deps.subscriptions.setRenewalCanceledAt(opened.id, sub.renewalCanceledAt);
    await deps.payments.attachSubscription(payment.id, opened.id);
    return true;
  }

  /** Called for every notification and every return to the site; safe to repeat. */
  async function settle(chargeId: string, order?: string): Promise<SettleOutcome> {
    const payment =
      (await deps.payments.findByCharge(provider.name, chargeId)) ??
      (order ? await adoptByOrder(chargeId, order) : null);
    if (!payment) return "unknown";
    if (payment.status !== "pending") return payment.status === "paid" ? "already" : "failed";

    const charge = await provider.fetchCharge(chargeId);
    if (charge.status === "failed") {
      await deps.payments.markFailed(payment.id);
      return "failed";
    }
    if (charge.status === "pending") return "pending";
    if (!charge.price || !samePrice(charge.price, payment)) {
      // Money was taken, so "failed" would invite the customer to pay again: it waits for a person to look.
      logEvent("payment.amount_mismatch", { paymentId: payment.id, provider: provider.name }, "error");
      return "pending";
    }

    const claimed = await deps.subscriptions.withPlanLock(payment.userId, async () => {
      if (!(await deps.payments.claimPaid(payment.id, now(), charge.email))) return null;
      return { opened: await openPaidMonth(payment) };
    });
    if (!claimed) return "already";
    if (claimed.opened) deps.onPaid?.(payment.id);
    logEvent("payment.granted", { paymentId: payment.id, userId: payment.userId, plan: payment.plan });
    return "granted";
  }

  /**
   * Looks at the attempts so far and writes down the next one. Both under one lock: a sweep that looked before another
   * wrote would charge the same month again, and the row's unique charge id cannot stop it once the bank has answered.
   */
  function nextRenewalStep(sub: RenewableSubscription, at: Date): Promise<RenewalStep> {
    return deps.subscriptions.withPlanLock(sub.userId, async () => {
      const known = (result: RenewalResult): RenewalStep => ({ kind: "known", result });
      const attempts = await deps.payments.findRenewals(sub.id, sub.currentPeriodEnd);
      // An attempt nobody answered says nothing about the card, so an outage never counts against the customer.
      const refusals = attempts.filter((row) => row.status === "failed" && !isUnanswered(row)).length;

      const last = attempts.at(-1);
      if (last?.status === "paid") return known(renewed(sub));
      if (last?.status === "pending") {
        if (!isUnanswered(last)) return { kind: "ask", chargeId: last.chargeId, refusals };
        if (at.getTime() - last.createdAt.getTime() < UNANSWERED_MS) return known(WAIT);
        await deps.payments.markFailed(last.id);
      }

      const price = await renewalPrice(sub);
      const email = (await deps.payments.findLastPaidForSubscription(sub.id))?.email ?? null;
      if (!provider.renews || !price || !sub.externalId) return known({ paid: false });
      const attempt = await deps.payments.create({
        userId: sub.userId,
        plan: sub.plan,
        provider: provider.name,
        chargeId: renewalOrderId(sub, attempts.length + 1),
        amountMinor: price.amountMinor,
        currency: price.currency,
        status: "pending",
        subscriptionId: sub.id,
        renewsFrom: sub.currentPeriodEnd,
        email,
        createdAt: at,
      });
      return { kind: "charge", attempt, externalId: sub.externalId, refusals };
    });
  }

  async function outcomeOf(chargeId: string, sub: RenewableSubscription, refusals: number): Promise<RenewalResult> {
    const outcome = await settle(chargeId);
    if (outcome === "granted" || outcome === "already") return renewed(sub);
    return outcome === "failed" ? refused(refusals + 1) : WAIT;
  }

  return {
    provider: provider.name,
    renews: provider.renews,
    renewalOf,
    renewalPrice,
    quote,
    settle,

    /** The customer's own switch; `false` when they have no renewal to switch. */
    async setRenewal(userId: number, on: boolean): Promise<boolean> {
      const active = await deps.subscriptions.findActiveByUser(userId);
      if (!active || renewalOf(active) === null) return false;
      await deps.subscriptions.setRenewalCanceledAt(active.id, on ? null : now());
      logEvent("subscription.renewal_switched", { userId, subscriptionId: active.id, on });
      return true;
    },

    async start(input: StartCheckoutInput): Promise<StartCheckoutResult> {
      const quoted = await quote(input.userId, input.plan);
      if (!quoted) return { ok: false };
      const price: Money = { amountMinor: quoted.payNowMinor, currency: quoted.price.currency };
      const checkout = await provider.createCheckout({
        orderId: orderId(input.userId, now()),
        label: input.label,
        price,
        returnUrl: input.returnUrl,
        recurring: true,
        ...(input.email && { email: input.email }),
        ...(input.lang && { lang: input.lang }),
      });
      // The price is pinned here, before the customer pays: settle compares the
      // charged amount to this row, and renewals repeat its monthly price.
      await deps.payments.create({
        userId: input.userId,
        plan: input.plan,
        provider: provider.name,
        chargeId: checkout.chargeId,
        amountMinor: price.amountMinor,
        monthlyAmountMinor: quoted.creditMinor ? quoted.price.amountMinor : null,
        currency: price.currency,
        status: "pending",
      });
      return { ok: true, url: checkout.redirectUrl };
    },

    /**
     * The renewal sweep's question for subscriptions this provider sold. The attempt is written down before the card
     * is charged, so that whatever breaks afterwards, the next sweep asks about that charge instead of making another.
     */
    async verifyRenewal(sub: RenewableSubscription, at: Date): Promise<RenewalResult> {
      const step = await nextRenewalStep(sub, at);
      if (step.kind === "known") return step.result;
      if (step.kind === "ask") return outcomeOf(step.chargeId, sub, step.refusals);

      const { attempt, externalId, refusals } = step;
      const charge = await provider.chargeRenewal(externalId, {
        orderId: attempt.chargeId,
        label: `Polyglot ${sub.plan}`,
        price: { amountMinor: attempt.amountMinor, currency: attempt.currency },
      });
      if (!charge) {
        await deps.payments.setChargeId(attempt.id, `declined-${attempt.chargeId}`);
        await deps.payments.markFailed(attempt.id);
        return refused(refusals + 1);
      }
      await deps.payments.setChargeId(attempt.id, charge.chargeId);
      return outcomeOf(charge.chargeId, sub, refusals);
    },
  };
}

export type HostedCheckoutService = ReturnType<typeof createHostedCheckoutService>;

/**
 * One renewal sweep over every channel: each subscription is renewed by the
 * provider that sold it; anything else (mock, closed) goes to `fallback`.
 */
export function routeRenewalsByProvider(
  routes: Record<string, Pick<PaymentPort, "verifyRenewal">>,
  fallback: PaymentPort,
): PaymentPort {
  return {
    createCheckout: (userId, plan) => fallback.createCheckout(userId, plan),
    verifyRenewal: (sub, now) => (routes[sub.provider] ?? fallback).verifyRenewal(sub, now),
  };
}
