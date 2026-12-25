/**
 * @business Paying for a plan, from the Buy button to the last renewal, over real HTTP and real Postgres.
 *
 * Only Comgate is replaced, by the local sandbox. The web server, the adapter, the ledger and the bot's nightly
 * sweep are the ones production runs (`test-helpers/payment-stack.ts`).
 *
 * Spec — buying:
 * - A paid checkout opens one month, in the ledger, on the plan page and in the bot. Repeated and simultaneous
 *   notifications open nothing more. Either the notification or the buyer's return is enough, in either format.
 * - A cancelled payment, a forged notification and an unpaid charge open nothing.
 * - Money taken twice for the same plan buys two months. An old, cheaper checkout never replaces a dearer plan.
 * - A purchase is all or nothing: when it fails half-way, the plan the buyer had is untouched and a retry completes it.
 *
 * Spec — renewing:
 * - One charge a month at the price paid, on the card saved by the first payment, extending the same period.
 * - A month is never charged twice: not after a lost answer, an unreachable status call or a restart.
 * - Only the customer's switch or a bank that keeps refusing ends a plan. Comgate's failures and our own missing
 *   keys never do, and one customer's failure never stops the others.
 */
import { paymentRepository, subscriptionRepository, userRepository } from "@polyglot/adapter-db";
import { addOneMonth } from "@polyglot/core";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { callbackQueryUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { type Buyer, createPaymentStack, type PaymentStack } from "./test-helpers/payment-stack.js";

const DAY_MS = 24 * 60 * 60 * 1000;

// One stack per test: its faults and its sandbox are never shared.
let shop: PaymentStack;
beforeEach(async () => {
  shop = await createPaymentStack();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await shop.close();
});

const settle = (buyer: Buyer, chargeId: string) => buyer.call("POST", "/api/plan/settle", { chargeId });
const planPage = async (buyer: Buyer) => (await buyer.call("GET", "/api/plan")).body;

/** Within a minute: the server stamps its own clock. */
function expectMonths(end: Date, months: number): void {
  let expected = new Date();
  for (let i = 0; i < months; i += 1) expected = addOneMonth(expected);
  expect(Math.abs(end.getTime() - expected.getTime())).toBeLessThan(60_000);
}

describe("buying a plan by card (e2e)", () => {
  it("opens one month everywhere: ledger, plan page and bot", async () => {
    const buyer = await shop.buyer();
    expect(await planPage(buyer)).toMatchObject({
      checkout: true,
      current: { name: "free", renews: null },
      plans: expect.arrayContaining([expect.objectContaining({ name: "plus", buyable: true })]),
    });

    const chargeId = await buyer.openCheckout("plus");
    expect(await paymentRepository.findByCharge("comgate", chargeId)).toMatchObject({
      userId: buyer.userId,
      amountMinor: 500,
      currency: "EUR",
      status: "pending",
    });
    expect(await buyer.plan()).toBe("free");

    const { returnedTo } = await shop.press(chargeId, "paid");
    expect(returnedTo).toContain(`/plan?charge=${chargeId}`);
    expect((await settle(buyer, chargeId)).body).toEqual({ outcome: "already" });

    const sub = await buyer.running();
    expect(sub).toMatchObject({ plan: "plus", provider: "comgate", externalId: chargeId });
    expectMonths(sub.currentPeriodEnd, 1);
    expect(await buyer.plan()).toBe("plus");
    expect(await paymentRepository.findByCharge("comgate", chargeId)).toMatchObject({
      status: "paid",
      subscriptionId: sub.id,
    });
    expect(await planPage(buyer)).toMatchObject({
      current: { name: "plus", renews: true, periodEnd: sub.currentPeriodEnd.toISOString() },
      plans: expect.arrayContaining([
        expect.objectContaining({ name: "plus", buyable: false }),
        expect.objectContaining({ name: "pro", buyable: true }),
      ]),
    });
    expect((await buyer.call("POST", "/api/plan/checkout", { plan: "plus" })).status).toBe(409);

    const { bot } = shop.web;
    bot.reset();
    const tap = { chatId: buyer.telegramId, fromId: buyer.telegramId, messageId: 1, data: "plan:upgrade" };
    await bot.dispatch(callbackQueryUpdate(tap));
    const offer = JSON.stringify(bot.sent);
    expect(offer).toContain("plan:buy:pro");
    expect(offer).not.toContain("plan:buy:plus");
  });

  it("opens nothing for a cancelled payment, and lets the buyer try again", async () => {
    const buyer = await shop.buyer();
    const chargeId = await buyer.openCheckout("plus");

    await shop.press(chargeId, "cancelled");

    expect((await settle(buyer, chargeId)).body).toEqual({ outcome: "failed" });
    expect(await buyer.plan()).toBe("free");
    expect(await subscriptionRepository.findActiveByUser(buyer.userId)).toBeNull();

    await buyer.buy("plus");
    expect(await buyer.plan()).toBe("plus");
  });

  it("opens nothing for a forged notification or an unpaid charge", async () => {
    const buyer = await shop.buyer();
    const chargeId = await buyer.openCheckout("pro");

    expect(await shop.notify({ transId: chargeId, status: "PAID" })).toBe(200);
    expect(await shop.notify({ transId: "FORGED", status: "PAID" })).toBe(200);
    expect(await shop.notify({ status: "PAID" })).toBe(400);

    expect(await buyer.plan()).toBe("free");
    expect((await settle(buyer, chargeId)).body).toEqual({ outcome: "pending" });
    expect((await settle(buyer, "FORGED")).body).toEqual({ outcome: "unknown" });
  });

  it("refuses what is not for sale", async () => {
    const buyer = await shop.buyer();
    for (const plan of ["free", "unlimited", "nonsense"]) {
      expect((await buyer.call("POST", "/api/plan/checkout", { plan })).status).toBe(409);
    }
  });

  it("opens the plan on the buyer's return when the notification is lost", async () => {
    shop.faults.pushes = "lost";
    const buyer = await shop.buyer();
    const chargeId = await buyer.buy("plus");
    expect(await buyer.plan()).toBe("free");

    expect((await settle(buyer, chargeId)).body).toEqual({ outcome: "granted" });
    expect(await buyer.plan()).toBe("plus");
  });

  it("opens the plan from a form-encoded notification, when the buyer closed the tab", async () => {
    shop.faults.pushes = "form";
    const buyer = await shop.buyer();

    await buyer.buy("plus");

    expect(await buyer.plan()).toBe("plus");
  });

  it("opens one month when notifications and the buyer's return arrive at once", async () => {
    shop.faults.pushes = "lost";
    const buyer = await shop.buyer();
    const chargeId = await buyer.buy("plus");

    await Promise.all([
      ...Array.from({ length: 5 }, () => shop.notify({ transId: chargeId })),
      ...Array.from({ length: 5 }, () => settle(buyer, chargeId)),
    ]);

    expectMonths((await buyer.running()).currentPeriodEnd, 1);
  });

  it("gives two months when the same plan was paid in two tabs", async () => {
    const buyer = await shop.buyer();
    const [first, second] = [await buyer.openCheckout("plus"), await buyer.openCheckout("plus")];

    await shop.press(first, "paid");
    await shop.press(second, "paid");

    const sub = await buyer.running();
    expect(sub).toMatchObject({ plan: "plus", externalId: second });
    expectMonths(sub.currentPeriodEnd, 2);
  });

  it("keeps Pro when an old Plus checkout is paid after it", async () => {
    const buyer = await shop.buyer();
    const oldTab = await buyer.openCheckout("plus");
    const pro = await buyer.buy("pro");

    await shop.press(oldTab, "paid");

    expect(await buyer.plan()).toBe("pro");
    expect(await buyer.running()).toMatchObject({ plan: "pro", externalId: pro });
  });

  it("moves Plus to Pro at once, and renews at the price of Pro", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    const pro = await buyer.buy("pro");
    const sub = await buyer.running();
    expect(sub).toMatchObject({ plan: "pro", externalId: pro });

    expect(await shop.nightAfterEnd(buyer)).toMatchObject({ renewed: 1, expired: 0 });

    expect(await paymentRepository.findLastPaidForSubscription(sub.id)).toMatchObject({
      plan: "pro",
      amountMinor: 1000,
    });
  });

  it("leaves the plan the buyer had when an upgrade fails half-way, and completes it on the next notification", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    vi.spyOn(userRepository, "updateSubscriptionPlan").mockRejectedValueOnce(new Error("connection lost"));

    const pro = await buyer.buy("pro");

    expect(await buyer.running()).toMatchObject({ plan: "plus" });
    expect(await buyer.plan()).toBe("plus");
    expect(await paymentRepository.findByCharge("comgate", pro)).toMatchObject({ status: "pending" });

    await shop.notify({ transId: pro });
    expect(await buyer.running()).toMatchObject({ plan: "pro" });
    expect(await buyer.plan()).toBe("pro");
  });
});

describe("renewing every month (e2e)", () => {
  it("charges once at the price paid and extends the same period, however often the sweep runs", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const first = await buyer.running();

    expect(await shop.nightAfterEnd(buyer)).toMatchObject({ renewed: 1, expired: 0 });
    const second = await buyer.running();
    expect(second.id).toBe(first.id);
    expect(second.currentPeriodEnd).toEqual(addOneMonth(first.currentPeriodEnd));
    expect(shop.taken(card)).toBe(2);
    expect(await paymentRepository.findLastPaidForSubscription(first.id)).toMatchObject({ amountMinor: 500 });

    // Before the new period ends there is nothing to charge.
    await shop.nightAfterEnd(buyer, -2);
    expect(shop.taken(card)).toBe(2);

    await shop.nightAfterEnd(buyer);
    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(second.currentPeriodEnd));
    expect(shop.taken(card)).toBe(3);
  });

  it("stops at the customer's word: the month runs out, no charge, then Free", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");

    expect((await buyer.call("POST", "/api/plan/renewal", { on: false })).body).toEqual({ renews: false });
    expect(await planPage(buyer)).toMatchObject({ current: { name: "plus", renews: false } });

    expect(await shop.nightAfterEnd(buyer)).toMatchObject({ renewed: 0, expired: 1 });
    expect(shop.taken(card)).toBe(1);
    expect(await buyer.plan()).toBe("free");
    expect((await buyer.call("POST", "/api/plan/renewal", { on: true })).status).toBe(409);
    expect(await planPage(buyer)).toMatchObject({
      plans: expect.arrayContaining([expect.objectContaining({ name: "plus", buyable: true })]),
    });
  });

  it("renews again when the customer changes their mind before the end", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    await buyer.call("POST", "/api/plan/renewal", { on: false });
    await buyer.call("POST", "/api/plan/renewal", { on: true });

    await shop.nightAfterEnd(buyer);

    expect(shop.taken(card)).toBe(2);
    expect(await buyer.plan()).toBe("plus");
  });

  it("does not charge again when Comgate stops answering right after a charge", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const end = (await buyer.running()).currentPeriodEnd;

    shop.faults.statusDown = true;
    await shop.nightAfterEnd(buyer).catch(() => null);
    expect(shop.taken(card)).toBe(2);
    expect(await buyer.plan()).toBe("plus");

    shop.faults.statusDown = false;
    await shop.nightAfterEnd(buyer, 1);
    expect(shop.taken(card)).toBe(2);
    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(end));
  });

  it("recognises a charge whose answer was lost by the notification that follows", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const end = (await buyer.running()).currentPeriodEnd;

    shop.faults.renewals = "unanswered";
    await shop.nightAfterEnd(buyer).catch(() => null);

    await vi.waitFor(async () => expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(end)));
    expect(shop.taken(card)).toBe(2);
  });

  it("keeps the plan while the bank thinks, and goes on with the same card", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const sub = await buyer.running();

    shop.faults.renewals = "pending";
    await shop.nightAfterEnd(buyer);
    await shop.nightAfterEnd(buyer, 1);
    expect(await buyer.plan()).toBe("plus");
    const waiting = await paymentRepository.findRenewals(sub.id, sub.currentPeriodEnd);
    expect(waiting).toHaveLength(1);

    await shop.press(waiting[0]!.chargeId, "paid");
    const renewed = await buyer.running();
    expect(renewed).toMatchObject({ id: sub.id, externalId: card });
    expect(renewed.currentPeriodEnd).toEqual(addOneMonth(sub.currentPeriodEnd));

    shop.faults.renewals = undefined;
    expect(await shop.nightAfterEnd(buyer)).toMatchObject({ renewed: 1 });
    expect(shop.taken(card)).toBe(3);
  });

  it("tries a refused card on five nights, then returns to Free", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    shop.faults.renewals = "declined";

    for (let night = 0; night < 4; night += 1) {
      await shop.nightAfterEnd(buyer, night);
      expect(await buyer.plan()).toBe("plus");
    }
    expect(await shop.nightAfterEnd(buyer, 4)).toMatchObject({ expired: 1 });

    expect(await buyer.plan()).toBe("free");
    expect(shop.taken(card)).toBe(1);
  });

  it("goes on from the old end when a refused card works on a later night", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const end = (await buyer.running()).currentPeriodEnd;
    shop.faults.renewals = "declined";
    await shop.nightAfterEnd(buyer);

    shop.faults.renewals = undefined;
    await shop.nightAfterEnd(buyer, 1);

    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(end));
    expect(shop.taken(card)).toBe(2);
  });

  it("never takes a plan away over Comgate's own failure, however long it lasts", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    shop.faults.renewals = "broken";
    for (let night = 0; night < 7; night += 1) await shop.nightAfterEnd(buyer, night).catch(() => null);
    expect(await buyer.plan()).toBe("plus");

    shop.faults.renewals = undefined;
    await shop.nightAfterEnd(buyer, 7);
    expect(shop.taken(card)).toBe(2);
  });

  it("never takes a plan away when the bot has no Comgate keys", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");

    await shop.nightAfterEnd(buyer, 0, {}).catch(() => null);

    expect(await buyer.plan()).toBe("plus");
  });

  it("renews the others when one customer's charge breaks", async () => {
    const [unlucky, lucky] = [await shop.buyer(), await shop.buyer()];
    shop.faults.onlyCard = await unlucky.buy("plus");
    const card = await lucky.buy("plus");
    shop.faults.renewals = "broken";

    await shop.nightAfterEnd([unlucky, lucky]).catch(() => null);

    expect(shop.taken(card)).toBe(2);
    expect([await unlucky.plan(), await lucky.plan()]).toEqual(["plus", "plus"]);
  });

  it("charges once when a second sweep passes while the first is between looking and charging", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    const end = (await buyer.running()).currentPeriodEnd;
    const look = paymentRepository.findRenewals;
    const looked = Promise.withResolvers<void>();
    const passed = Promise.withResolvers<void>();
    const looking = vi.spyOn(paymentRepository, "findRenewals").mockImplementationOnce(async (...asked) => {
      const attempts = await look(...asked);
      looked.resolve();
      // A second sweep that rightly waits for this one must not hold it for ever; two seconds is ample for a whole one.
      await Promise.race([passed.promise, new Promise((done) => setTimeout(done, 2000))]);
      return attempts;
    });
    onTestFinished(() => looking.mockRestore());

    const first = shop.nightAfterEnd(buyer);
    await looked.promise;
    // Started from here and not from inside the first, where it would run in the first one's transaction.
    await shop.nightAfterEnd(buyer).then(passed.resolve);
    await first;

    expect(shop.taken(card)).toBe(2);
    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(end));
  });
});

describe("a renewal confirmed after the customer changed something (e2e)", () => {
  it("opens the paid month when the renewal was switched off while the bank was thinking", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    const sub = await buyer.running();
    shop.faults.renewals = "pending";
    await shop.nightAfterEnd(buyer);
    await buyer.call("POST", "/api/plan/renewal", { on: false });
    await shop.nightAfterEnd(buyer, 1);
    expect(await buyer.plan()).toBe("free");

    const [late] = await paymentRepository.findRenewals(sub.id, sub.currentPeriodEnd);
    await shop.press(late!.chargeId, "paid");

    expect(await buyer.plan()).toBe("plus");
    expect(await planPage(buyer)).toMatchObject({ current: { name: "plus", renews: false } });
    expect((await buyer.running()).currentPeriodEnd.getTime()).toBeGreaterThan(Date.now() + 27 * DAY_MS);
  });
});
