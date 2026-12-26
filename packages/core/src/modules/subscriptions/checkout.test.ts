/**
 * @business Hosted checkout — the web sells through a card gateway, the bot through
 * its own channel, and both write the same `payments` + `subscriptions` ledger.
 *
 * Spec:
 * - start: an unpriced plan is refused; otherwise the provider opens a recurring
 *   checkout and a pending payment pins the price the customer saw.
 * - settle(chargeId): only the provider's re-fetched state grants access. Pending
 *   grants nothing; failed marks the payment failed; paid grants one month exactly
 *   once — a duplicate notification is a no-op; a charged amount that differs from
 *   the order, or is missing, grants nothing and waits for a person.
 * - renewal: charges the saved card at the monthly price last paid (no silent repricing), or at the catalog's
 *   price once an admin has moved the customer to another plan;
 *   paid extends one month from the old period end; a refused card gets five nights,
 *   an unanswered charge is not repeated the same night, and an unknown answer throws.
 *   The flows across the ledger are in apps/web-api/src/payments.integration.test.ts.
 * - switching the renewal: the customer turns it off and on; only a subscription this
 *   provider sold and can charge again has a renewal to switch.
 * - routing: the renewal sweep asks the provider that sold each subscription.
 */
import { describe, expect, it, vi } from "vitest";
import type { ChargeState, HostedPaymentProvider, PaymentPort } from "../../ports/payment.port.js";
import type { CreatePaymentInput, Payment, PaymentRepository } from "../../ports/payment.repository.js";
import type { Subscription, SubscriptionRepository } from "../../ports/subscription.repository.js";
import { createHostedCheckoutService, routeRenewalsByProvider } from "./checkout.js";

const NOW = new Date("2026-11-15T10:00:00Z");

function memoryPayments(): PaymentRepository & { rows: Payment[] } {
  const rows: Payment[] = [];
  return {
    rows,
    async create(input: CreatePaymentInput) {
      const row: Payment = {
        id: rows.length + 1,
        ...input,
        subscriptionId: input.subscriptionId ?? null,
        renewsFrom: input.renewsFrom ?? null,
        monthlyAmountMinor: input.monthlyAmountMinor ?? null,
        email: input.email ?? null,
        confirmedAt: null,
        withdrawalId: null,
        refundedAt: null,
        createdAt: input.createdAt ?? NOW,
        paidAt: input.status === "paid" ? NOW : null,
      };
      rows.push(row);
      return row;
    },
    async findByCharge(provider, chargeId) {
      return rows.find((r) => r.provider === provider && r.chargeId === chargeId) ?? null;
    },
    async claimPaid(id, paidAt) {
      const row = rows.find((r) => r.id === id);
      if (!row || row.status !== "pending") return null;
      Object.assign(row, { status: "paid", paidAt });
      return row;
    },
    async setChargeId(id, chargeId) {
      const row = rows.find((r) => r.id === id);
      if (row) row.chargeId = chargeId;
    },
    async findRenewals(subscriptionId, renewsFrom) {
      return rows.filter(
        (r) => r.subscriptionId === subscriptionId && r.renewsFrom?.getTime() === renewsFrom.getTime(),
      );
    },
    async markFailed(id) {
      const row = rows.find((r) => r.id === id);
      if (row) row.status = "failed";
    },
    async attachSubscription(id, subscriptionId) {
      const row = rows.find((r) => r.id === id);
      if (row) row.subscriptionId = subscriptionId;
    },
    async findLastPaidForSubscription(subscriptionId) {
      return rows.filter((r) => r.subscriptionId === subscriptionId && r.status === "paid").at(-1) ?? null;
    },
    async findById(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    // Withdrawals and letters are covered over the real ledger, in apps/web-api/src/payments.integration.test.ts.
    findPaidByUser: async () => [],
    markWithdrawn: async () => [],
    findRefundsDue: async () => [],
    markRefunded: async () => undefined,
    findUnconfirmed: async () => [],
    markConfirmed: async () => undefined,
  };
}

function memorySubscriptions(): SubscriptionRepository & { rows: Subscription[] } {
  const rows: Subscription[] = [];
  return {
    rows,
    withPlanLock: (_userId, change) => change(),
    async findById(id) {
      return rows.find((r) => r.id === id) ?? null;
    },
    async create(input) {
      const row: Subscription = {
        id: rows.length + 1,
        userId: input.userId,
        plan: input.plan,
        status: "active",
        provider: input.provider ?? "mock",
        externalId: input.externalId ?? null,
        currentPeriodEnd: input.currentPeriodEnd,
        renewalCanceledAt: null,
        replacesId: input.replacesId ?? null,
        createdAt: NOW,
        updatedAt: NOW,
      };
      rows.push(row);
      return row;
    },
    async findActiveByUser(userId) {
      return rows.find((r) => r.userId === userId && r.status === "active") ?? null;
    },
    async findUnbilledEnd() {
      return null;
    },
    async findTrialByUser() {
      return null;
    },
    async findTrialsEndingBetween() {
      return [];
    },
    async findExpired() {
      return [];
    },
    async findReplacements(id) {
      return rows.filter((r) => r.replacesId === id);
    },
    async extend(id, end) {
      const row = rows.find((r) => r.id === id);
      if (row) row.currentPeriodEnd = end;
    },
    async updateStatus(id, status) {
      const row = rows.find((r) => r.id === id);
      if (row) row.status = status;
    },
    async changePlan(id, plan) {
      const row = rows.find((r) => r.id === id);
      if (row) row.plan = plan;
    },
    async setRenewalCanceledAt(id, at) {
      const row = rows.find((r) => r.id === id);
      if (row) row.renewalCanceledAt = at;
    },
  };
}

function fakeProvider(charge: ChargeState = { status: "paid", price: { amountMinor: 500, currency: "EUR" } }) {
  const state = { charge, renewal: { chargeId: "renew-1" } as { chargeId: string } | null };
  const provider: HostedPaymentProvider & { state: typeof state } = {
    name: "gateway",
    renews: true,
    state,
    createCheckout: vi.fn(async () => ({ chargeId: "ch-1", redirectUrl: "https://pay.example/ch-1" })),
    fetchCharge: vi.fn(async () => state.charge),
    chargeRenewal: vi.fn(async () => state.renewal),
    refund: vi.fn(async () => undefined),
  };
  return provider;
}

function arrange(
  provider = fakeProvider(),
  price: { amountMinor: number; currency: string } | null = {
    amountMinor: 500,
    currency: "EUR",
  },
) {
  const payments = memoryPayments();
  const subscriptions = memorySubscriptions();
  const users = { updateSubscriptionPlan: vi.fn(async () => null) };
  const service = createHostedCheckoutService({
    provider,
    payments,
    subscriptions,
    users,
    priceOf: async () => price,
    now: () => NOW,
  });
  return { service, provider, payments, subscriptions, users };
}

const START = { userId: 7, plan: "plus", label: "Polyglot Plus", returnUrl: "https://learn.test/plan" };

describe("hosted checkout — start", () => {
  it("opens a recurring checkout and pins the shown price on a pending payment", async () => {
    const { service, provider, payments } = arrange();

    const result = await service.start(START);

    expect(result).toEqual({ ok: true, url: "https://pay.example/ch-1" });
    expect(provider.createCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ recurring: true, price: { amountMinor: 500, currency: "EUR" } }),
    );
    expect(payments.rows).toMatchObject([
      { userId: 7, plan: "plus", provider: "gateway", chargeId: "ch-1", amountMinor: 500, status: "pending" },
    ]);
  });

  it("refuses a plan that has no price, without reaching the provider", async () => {
    const { service, provider } = arrange(fakeProvider(), null);

    expect(await service.start(START)).toEqual({ ok: false });
    expect(provider.createCheckout).not.toHaveBeenCalled();
  });
});

describe("hosted checkout — settle", () => {
  it("grants one month of the bought plan once the provider confirms the charge", async () => {
    const { service, payments, subscriptions, users } = arrange();
    await service.start(START);

    expect(await service.settle("ch-1")).toBe("granted");

    expect(subscriptions.rows).toMatchObject([
      { userId: 7, plan: "plus", status: "active", provider: "gateway", externalId: "ch-1" },
    ]);
    expect(subscriptions.rows[0]?.currentPeriodEnd.toISOString()).toBe("2026-12-15T10:00:00.000Z");
    expect(users.updateSubscriptionPlan).toHaveBeenCalledWith(7, "plus");
    expect(payments.rows[0]).toMatchObject({ status: "paid", subscriptionId: 1 });
  });

  it("never grants twice when the provider repeats the notification", async () => {
    const { service, subscriptions } = arrange();
    await service.start(START);

    await service.settle("ch-1");
    expect(await service.settle("ch-1")).toBe("already");

    expect(subscriptions.rows).toHaveLength(1);
  });

  it("grants nothing while the charge is still pending", async () => {
    const { service, subscriptions } = arrange(fakeProvider({ status: "pending" }));
    await service.start(START);

    expect(await service.settle("ch-1")).toBe("pending");
    expect(subscriptions.rows).toHaveLength(0);
  });

  it("records a declined charge as failed and grants nothing", async () => {
    const { service, payments, subscriptions } = arrange(fakeProvider({ status: "failed" }));
    await service.start(START);

    expect(await service.settle("ch-1")).toBe("failed");
    expect(payments.rows[0]?.status).toBe("failed");
    expect(subscriptions.rows).toHaveLength(0);
  });

  it.each([
    ["a different amount", { amountMinor: 1, currency: "EUR" }],
    ["another currency", { amountMinor: 500, currency: "CZK" }],
    ["no amount", undefined],
  ])("grants nothing, and does not call it failed, when the paid charge shows %s", async (_case, price) => {
    const { service, subscriptions, payments } = arrange(fakeProvider({ status: "paid", ...(price && { price }) }));
    await service.start(START);

    expect(await service.settle("ch-1")).toBe("pending");
    expect(subscriptions.rows).toHaveLength(0);
    expect(payments.rows[0]?.status).toBe("pending");
  });

  it("ignores a charge it never opened", async () => {
    const { service } = arrange();
    expect(await service.settle("forged")).toBe("unknown");
  });
});

describe("hosted checkout — renewal", () => {
  async function granted(provider = fakeProvider()) {
    const ctx = arrange(provider);
    await ctx.service.start(START);
    await ctx.service.settle("ch-1");
    const sub = ctx.subscriptions.rows[0];
    if (!sub) throw new Error("no subscription");
    // A copy, as the sweep holds: the ledger moves its own row on.
    return { ...ctx, sub: { ...sub } };
  }

  it("charges the saved card at the price last paid and extends one month", async () => {
    const { service, provider, payments, sub } = await granted();

    const result = await service.verifyRenewal(sub, NOW);

    expect(provider.chargeRenewal).toHaveBeenCalledWith(
      "ch-1",
      expect.objectContaining({ price: { amountMinor: 500, currency: "EUR" } }),
    );
    expect(result).toEqual({ paid: true, periodEnd: new Date("2027-01-15T10:00:00.000Z") });
    expect(payments.rows.at(-1)).toMatchObject({ chargeId: "renew-1", status: "paid", subscriptionId: sub.id });
  });

  const night = (sub: Subscription, count: number) =>
    new Date(sub.currentPeriodEnd.getTime() + count * 24 * 60 * 60 * 1000);

  it("gives a refused card five nights before the plan ends", async () => {
    const provider = fakeProvider();
    const { service, payments, sub } = await granted(provider);
    provider.state.renewal = null;

    for (const count of [0, 1, 2, 3]) {
      expect(await service.verifyRenewal(sub, night(sub, count))).toEqual({ paid: false, retry: true });
    }
    expect(await service.verifyRenewal(sub, night(sub, 4))).toEqual({ paid: false });
    expect(payments.rows.slice(1).map((row) => row.status)).toEqual(Array(5).fill("failed"));
  });

  it("writes the attempt down before the card is charged, and does not repeat it the same night", async () => {
    const provider = fakeProvider();
    const { service, payments, sub } = await granted(provider);
    vi.mocked(provider.chargeRenewal).mockImplementationOnce(async (_card, { orderId }) => {
      expect(payments.rows.at(-1)).toMatchObject({ chargeId: orderId, status: "pending", subscriptionId: sub.id });
      throw new Error("socket hang up");
    });

    await expect(service.verifyRenewal(sub, night(sub, 0))).rejects.toThrow("socket hang up");
    expect(await service.verifyRenewal(sub, night(sub, 0))).toEqual({ paid: false, retry: true });
    expect(provider.chargeRenewal).toHaveBeenCalledTimes(1);

    // A day without an answer or a notification: the request never reached the bank.
    expect(await service.verifyRenewal(sub, night(sub, 1))).toMatchObject({ paid: true });
    expect(provider.chargeRenewal).toHaveBeenCalledTimes(2);
  });

  it("matches a notification to an attempt only by the provider's own record of the order", async () => {
    const provider = fakeProvider();
    const { service, payments, subscriptions, sub } = await granted(provider);
    vi.mocked(provider.chargeRenewal).mockRejectedValueOnce(new Error("socket hang up"));
    await service.verifyRenewal(sub, night(sub, 0)).catch(() => null);
    const order = payments.rows.at(-1)!.chargeId;

    // Somebody's own cheap payment, sent with another customer's order id.
    provider.state.charge = { status: "paid", price: { amountMinor: 500, currency: "EUR" }, orderId: "other" };
    expect(await service.settle("theirs", order)).toBe("unknown");

    provider.state.charge = { ...provider.state.charge, orderId: order };
    expect(await service.settle("renew-9", order)).toBe("granted");
    expect(subscriptions.rows[0]?.currentPeriodEnd.toISOString()).toBe("2027-01-15T10:00:00.000Z");
  });

  it("lets the period run out when the shop cannot charge a card again", async () => {
    const provider = { ...fakeProvider(), renews: false };
    const { service, sub } = await granted(provider);

    expect(await service.verifyRenewal(sub, night(sub, 0))).toEqual({ paid: false });
    expect(provider.chargeRenewal).not.toHaveBeenCalled();
  });
});

describe("hosted checkout — switching the renewal", () => {
  it("turns the renewal off and back on for a plan this provider sold", async () => {
    const { service, subscriptions } = arrange();
    await service.start(START);
    await service.settle("ch-1");
    const sub = subscriptions.rows[0]!;
    expect(service.renewalOf(sub)).toBe(true);

    expect(await service.setRenewal(7, false)).toBe(true);
    expect(service.renewalOf(sub)).toBe(false);
    expect(sub.status).toBe("active");

    expect(await service.setRenewal(7, true)).toBe(true);
    expect(service.renewalOf(sub)).toBe(true);
  });

  it("has nothing to switch without a plan, or for a plan sold elsewhere", async () => {
    const { service, subscriptions } = arrange();
    expect(await service.setRenewal(7, false)).toBe(false);

    await subscriptions.create({ userId: 7, plan: "pro", provider: "trial", currentPeriodEnd: NOW });
    expect(await service.setRenewal(7, false)).toBe(false);
    expect(subscriptions.rows[0]?.renewalCanceledAt).toBeNull();
  });

  it("has nothing to switch while the shop cannot charge a card again", async () => {
    const { service, subscriptions } = arrange({ ...fakeProvider(), renews: false });
    const sub = await subscriptions.create({ userId: 7, plan: "plus", provider: "gateway", currentPeriodEnd: NOW });
    expect(service.renewalOf(sub)).toBeNull();
  });
});

describe("routeRenewalsByProvider", () => {
  const sub = { id: 1, userId: 1, plan: "plus", externalId: "x", currentPeriodEnd: NOW };

  it("asks the provider that sold the subscription", async () => {
    const gateway = { verifyRenewal: vi.fn(async () => ({ paid: true, periodEnd: NOW })) };
    const fallback: PaymentPort = {
      createCheckout: vi.fn(async () => ({ ok: true })),
      verifyRenewal: vi.fn(async () => ({ paid: false })),
    };
    const port = routeRenewalsByProvider({ gateway }, fallback);

    expect(await port.verifyRenewal({ ...sub, provider: "gateway" }, NOW)).toEqual({ paid: true, periodEnd: NOW });
    expect(await port.verifyRenewal({ ...sub, provider: "mock" }, NOW)).toEqual({ paid: false });
    expect(fallback.verifyRenewal).toHaveBeenCalledTimes(1);
  });
});
