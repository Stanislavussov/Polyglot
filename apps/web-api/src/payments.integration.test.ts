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
 * Spec — moving to a dearer plan, and free days:
 * - The paid days left are taken off the price. The page shows the sum the card is charged; renewals cost the full price.
 * - The same days are never counted twice: a checkout paid when they are gone buys as much time as its money covers.
 * - Days of the free week still ahead are added to the paid month, whichever plan is bought.
 *
 * Spec — a plan changed by an admin:
 * - The card goes on being charged, at the price of the new plan. A plan with no price ends the charges.
 *
 * Spec — withdrawing from the contract (Civil Code § 1830a):
 * - For 14 days every purchase has its way out on the plan page. All the money goes back, the plan ends, the card is
 *   not charged again. After an upgrade the earlier plan comes back for the days that were counted into the price,
 *   and then has a way out of its own. Days of the free week that are left come back too.
 * - The statement counts once, however often it is sent, and never touches somebody else's purchase.
 * - The receipt of the statement goes out by mail with its content and moment. A refund the gateway did not accept and
 *   a letter that did not leave are tried again.
 *
 * Spec — letters:
 * - A purchase is confirmed with the order and the terms; each monthly charge gets a receipt. Nothing is sent twice.
 *
 * Spec — renewing:
 * - One charge a month at the price paid, on the card saved by the first payment, extending the same period.
 * - A month is never charged twice: not after a lost answer, an unreachable status call or a restart.
 * - Only the customer's switch or a bank that keeps refusing ends a plan. Comgate's failures and our own missing
 *   keys never do, and one customer's failure never stops the others.
 */
import { paymentRepository, subscriptionRepository, userRepository, withdrawalRepository } from "@polyglot/adapter-db";
import { addOneMonth, grantOnboardingTrial } from "@polyglot/core";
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

const offerOf = async (buyer: Buyer, plan: string) =>
  ((await planPage(buyer)) as { plans: { name: string; upgrade: unknown }[] }).plans.find((one) => one.name === plan);
const paymentOf = (chargeId: string) => paymentRepository.findByCharge("comgate", chargeId);

describe("moving to a dearer plan (e2e)", () => {
  it("asks only for the difference right after buying Plus, then renews at the price of Pro", async () => {
    const buyer = await shop.buyer();
    expect(await offerOf(buyer, "pro")).toMatchObject({ priceUsdCents: 1000, upgrade: null });
    await buyer.buy("plus");
    expect(await offerOf(buyer, "pro")).toMatchObject({ upgrade: { creditCents: 500, payNowCents: 500 } });

    const pro = await buyer.buy("pro");

    expect(await paymentOf(pro)).toMatchObject({ amountMinor: 500, monthlyAmountMinor: 1000, status: "paid" });
    const sub = await buyer.running();
    expect(sub).toMatchObject({ plan: "pro", externalId: pro });
    expectMonths(sub.currentPeriodEnd, 1);
    expect(await planPage(buyer)).toMatchObject({ current: { renews: true, renewalPriceCents: 1000 } });

    await shop.nightAfterEnd(buyer);
    expect(await paymentRepository.findLastPaidForSubscription(sub.id)).toMatchObject({
      plan: "pro",
      amountMinor: 1000,
    });
    expect(shop.taken(pro)).toBe(2);
  });

  it("counts the days that are left, the one that has begun included", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    const end = new Date(Date.now() + 9.5 * DAY_MS);
    await subscriptionRepository.extend((await buyer.running()).id, end);

    const offer = (await offerOf(buyer, "pro")) as { upgrade: { creditCents: number; payNowCents: number } };

    const monthDays = Math.round((addOneMonth(new Date()).getTime() - Date.now()) / DAY_MS);
    expect(offer.upgrade.creditCents).toBe(Math.floor((500 * 10) / monthDays));
    expect((await paymentOf(await buyer.openCheckout("pro")))?.amountMinor).toBe(offer.upgrade.payNowCents);
    expect(offer.upgrade.payNowCents + offer.upgrade.creditCents).toBe(1000);
  });

  it("does not count the same days twice when two Pro checkouts are paid", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    const [first, second] = [await buyer.openCheckout("pro"), await buyer.openCheckout("pro")];

    await shop.press(first, "paid");
    const { currentPeriodEnd } = await buyer.running();
    await shop.press(second, "paid");

    // The second paid half of a month's price, and no Plus days were left to make up the rest.
    const added = ((await buyer.running()).currentPeriodEnd.getTime() - currentPeriodEnd.getTime()) / DAY_MS;
    expect(added).toBeGreaterThan(13.5);
    expect(added).toBeLessThan(16);
  });

  it("gives the time the money covers when the counted days ran out before the payment", async () => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");
    const late = await buyer.openCheckout("pro");
    await subscriptionRepository.extend((await buyer.running()).id, new Date(Date.now() - DAY_MS));

    await shop.press(late, "paid");

    const days = ((await buyer.running()).currentPeriodEnd.getTime() - Date.now()) / DAY_MS;
    expect(await buyer.plan()).toBe("pro");
    expect(days).toBeGreaterThan(13.5);
    expect(days).toBeLessThan(16);
  });

  it("turns paid days worth more than the new plan into a longer first period", async () => {
    const buyer = await shop.buyer();
    const tabs = [await buyer.openCheckout("plus"), await buyer.openCheckout("plus"), await buyer.openCheckout("plus")];
    for (const tab of tabs) await shop.press(tab, "paid");

    const pro = await buyer.buy("pro");

    // Three months of Plus are 15, a month of Pro is 10: 1 is charged, as a card cannot pay nothing, and 6 become time.
    expect(await paymentOf(pro)).toMatchObject({ amountMinor: 100 });
    const days = ((await buyer.running()).currentPeriodEnd.getTime() - Date.now()) / DAY_MS;
    expect(days).toBeGreaterThan(44);
    expect(days).toBeLessThan(51);
  });

  it("keeps Pro bought for the difference when an old Plus checkout is paid after it", async () => {
    const buyer = await shop.buyer();
    const oldTab = await buyer.openCheckout("plus");
    await buyer.buy("plus");
    const pro = await buyer.buy("pro");

    await shop.press(oldTab, "paid");

    expect(await buyer.running()).toMatchObject({ plan: "pro", externalId: pro });
  });
});

describe("buying during the free week (e2e)", () => {
  const FREE_DAYS_MS = 7 * DAY_MS;

  it.each(["plus", "pro"])("adds the free days left to the paid month of %s", async (plan) => {
    const buyer = await shop.buyer();
    await grantOnboardingTrial({ subscriptions: subscriptionRepository, users: userRepository }, buyer.userId);
    const trialEnd = (await buyer.running()).currentPeriodEnd;
    expect(await offerOf(buyer, plan)).toMatchObject({ buyable: true, upgrade: null });

    await buyer.buy(plan);

    expect(await buyer.plan()).toBe(plan);
    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(trialEnd));
  });

  it("counts only paid days when Plus becomes Pro in the same week, and keeps the free ones", async () => {
    const buyer = await shop.buyer();
    await grantOnboardingTrial({ subscriptions: subscriptionRepository, users: userRepository }, buyer.userId);
    const trialEnd = (await buyer.running()).currentPeriodEnd;
    expect(trialEnd.getTime() - Date.now()).toBeGreaterThan(FREE_DAYS_MS - 60_000);
    await buyer.buy("plus");

    const pro = await buyer.buy("pro");

    expect(await paymentOf(pro)).toMatchObject({ amountMinor: 500 });
    expect((await buyer.running()).currentPeriodEnd).toEqual(addOneMonth(trialEnd));
  });
});

describe("a payer's plan changed by an admin (e2e)", () => {
  it.each([
    { from: "plus", to: "pro", price: 1000 },
    { from: "pro", to: "plus", price: 500 },
  ])("goes on charging the card, at the price of $to instead of $from", async ({ from, to, price }) => {
    const buyer = await shop.buyer();
    const card = await buyer.buy(from);
    const before = await buyer.running();

    expect(await shop.adminSetsPlan(buyer, to)).toBe(200);

    expect(await buyer.plan()).toBe(to);
    expect(await buyer.running()).toMatchObject({ id: before.id, plan: to, currentPeriodEnd: before.currentPeriodEnd });
    expect(await planPage(buyer)).toMatchObject({ current: { name: to, renews: true, renewalPriceCents: price } });
    for (const month of [2, 3]) {
      await shop.nightAfterEnd(buyer);
      expect(shop.taken(card)).toBe(month);
      expect(await paymentRepository.findLastPaidForSubscription(before.id)).toMatchObject({
        plan: to,
        amountMinor: price,
      });
    }
    expect(await buyer.plan()).toBe(to);
  });

  it.each(["free", "unlimited"])("charges nothing more once the plan is %s, which has no price", async (plan) => {
    const buyer = await shop.buyer();
    await buyer.buy("plus");

    await shop.adminSetsPlan(buyer, plan);

    expect(await buyer.plan()).toBe(plan);
    expect(await subscriptionRepository.findActiveByUser(buyer.userId)).toBeNull();
    expect(await planPage(buyer)).toMatchObject({ current: { name: plan, renews: null, renewalPriceCents: null } });
  });

  it("does not turn on a renewal the customer switched off", async () => {
    const buyer = await shop.buyer();
    const card = await buyer.buy("plus");
    await buyer.call("POST", "/api/plan/renewal", { on: false });

    await shop.adminSetsPlan(buyer, "pro");
    await shop.nightAfterEnd(buyer);

    expect(shop.taken(card)).toBe(1);
    expect(await buyer.plan()).toBe("free");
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

interface Offer {
  paymentId: number;
  planLabel: string;
  amountMinor: number;
  email: string | null;
}
const offers = async (buyer: Buyer) => ((await planPage(buyer)) as { withdrawable: Offer[] }).withdrawable;
/** Each buyer has an address of their own: parallel tests share one database, and the follow-up reads all of it. */
const addressOf = (buyer: Buyer) => `payer-${buyer.userId}@example.com`;
const withdraw = (buyer: Buyer, paymentId: number | undefined) =>
  buyer.call("POST", "/api/plan/withdraw", { paymentId, name: " Jana Nováková ", email: addressOf(buyer) });
const daysLeft = (end: Date) => (end.getTime() - Date.now()) / DAY_MS;

async function buyerWithAddress(): Promise<Buyer> {
  const buyer = await shop.buyer();
  shop.faults.payerEmail = addressOf(buyer);
  return buyer;
}

describe("withdrawing from the contract (e2e)", () => {
  it("returns the money, ends the plan and confirms the statement by mail", async () => {
    const buyer = await buyerWithAddress();
    const chargeId = await buyer.buy("plus");
    const [offer] = await offers(buyer);
    expect(offer).toMatchObject({ planLabel: "Plus", amountMinor: 500, email: addressOf(buyer) });

    const answer = await withdraw(buyer, offer?.paymentId);

    expect(answer).toMatchObject({ status: 200, body: { receivedAt: expect.any(String) } });
    expect(await buyer.plan()).toBe("free");
    expect(await subscriptionRepository.findActiveByUser(buyer.userId)).toBeNull();
    expect(await offers(buyer)).toEqual([]);
    await vi.waitFor(() => expect(shop.returned(chargeId)).toBe(500));
    await vi.waitFor(async () =>
      expect(await paymentRepository.findByCharge("comgate", chargeId)).toMatchObject({ refundedAt: expect.any(Date) }),
    );
    const receipt = await vi.waitFor(() => {
      const found = shop.letters(addressOf(buyer)).find(({ text }) => text.includes("Jana Nováková"));
      if (!found) throw new Error("no receipt yet");
      return found;
    });
    expect(receipt.text).toContain(chargeId);
    expect(receipt.text).toContain("€5");
    expect(receipt.text).toMatch(/\d{1,2}[:.]\d{2}[:.]\d{2}/);
  });

  it("counts a repeated statement once", async () => {
    const buyer = await buyerWithAddress();
    const chargeId = await buyer.buy("plus");
    const [offer] = await offers(buyer);

    const answers = await Promise.all([1, 2, 3].map(() => withdraw(buyer, offer?.paymentId)));

    expect(new Set(answers.map(({ body }) => JSON.stringify(body))).size).toBe(1);
    await vi.waitFor(() => expect(shop.returned(chargeId)).toBe(500));
    await shop.followUp(20);
    expect(shop.returned(chargeId)).toBe(500);
    expect(shop.letters(addressOf(buyer)).filter(({ text }) => text.includes("Jana"))).toHaveLength(1);
  });

  it("gives the earlier plan back after an upgrade, with its counted days and its own way out", async () => {
    const buyer = await buyerWithAddress();
    const plusCharge = await buyer.buy("plus");
    const proCharge = await buyer.buy("pro");
    // Plus was counted into Pro, so only the newer purchase can go.
    const [pro, ...others] = await offers(buyer);
    expect(pro).toMatchObject({ planLabel: "Pro", amountMinor: 500 });
    expect(others).toEqual([]);

    await withdraw(buyer, pro?.paymentId);

    const back = await buyer.running();
    expect(back).toMatchObject({ plan: "plus", externalId: plusCharge });
    expectMonths(back.currentPeriodEnd, 1);
    expect(await buyer.plan()).toBe("plus");
    await vi.waitFor(() => expect(shop.returned(proCharge)).toBe(500));
    expect(shop.returned(plusCharge)).toBe(0);

    const [plus] = await offers(buyer);
    expect(plus).toMatchObject({ planLabel: "Plus", amountMinor: 500 });
    await withdraw(buyer, plus?.paymentId);
    expect(await buyer.plan()).toBe("free");
    await vi.waitFor(() => expect(shop.returned(plusCharge)).toBe(500));
  });

  it("does not turn on a renewal the customer switched off after the upgrade", async () => {
    const buyer = await buyerWithAddress();
    await buyer.buy("plus");
    await buyer.buy("pro");
    await buyer.call("POST", "/api/plan/renewal", { on: false });

    const [pro] = await offers(buyer);
    await withdraw(buyer, pro?.paymentId);

    expect(await buyer.running()).toMatchObject({ plan: "plus", renewalCanceledAt: expect.any(Date) });
  });

  it("gives back what is left of the free week", async () => {
    const buyer = await buyerWithAddress();
    await grantOnboardingTrial({ subscriptions: subscriptionRepository, users: userRepository }, buyer.userId);
    await buyer.buy("plus");

    const [offer] = await offers(buyer);
    await withdraw(buyer, offer?.paymentId);

    const trial = await buyer.running();
    expect(trial).toMatchObject({ provider: "trial", plan: "pro" });
    expect(daysLeft(trial.currentPeriodEnd)).toBeCloseTo(7, 1);
    expect(await buyer.plan()).toBe("pro");
  });

  it("refuses somebody else's purchase, an unpaid one and a statement without a name or an address", async () => {
    const [buyer, stranger] = [await buyerWithAddress(), await shop.buyer()];
    await buyer.buy("plus");
    const unpaid = await paymentRepository.findByCharge("comgate", await stranger.openCheckout("plus"));
    const [offer] = await offers(buyer);

    expect((await withdraw(stranger, offer?.paymentId)).status).toBe(409);
    expect((await withdraw(stranger, unpaid?.id)).status).toBe(409);
    for (const wrong of [
      { name: " ", email: "a@b.cz" },
      { name: "Jana", email: "not an address" },
    ]) {
      const { status } = await buyer.call("POST", "/api/plan/withdraw", { paymentId: offer?.paymentId, ...wrong });
      expect(status).toBe(400);
    }
    expect(await buyer.plan()).toBe("plus");
    expect(await offers(stranger)).toEqual([]);
  });

  it("closes the way out after the 14 days, a last day moved past Christmas included", async () => {
    const buyer = await buyerWithAddress();
    await buyer.buy("plus");
    const [offer] = await offers(buyer);
    onTestFinished(() => void vi.useRealTimers());

    vi.useFakeTimers({ now: Date.now() + 19 * DAY_MS, toFake: ["Date"] });
    const checkout = shop.web.services.hostedCheckout;
    expect(await checkout?.withdrawable(buyer.userId)).toHaveLength(1);
    vi.setSystemTime(Date.now() + 2 * DAY_MS);
    expect(await checkout?.withdrawable(buyer.userId)).toEqual([]);
    expect(
      await checkout?.withdraw({
        userId: buyer.userId,
        paymentId: offer?.paymentId ?? 0,
        name: "Jana",
        email: addressOf(buyer),
        lang: "cs",
      }),
    ).toBeNull();
  });

  it("offers no way out of a renewal: it is the same contract", async () => {
    const buyer = await buyerWithAddress();
    await buyer.buy("plus");
    const [first] = await offers(buyer);
    await shop.nightAfterEnd(buyer);

    expect((await offers(buyer)).map(({ paymentId }) => paymentId)).toEqual([first?.paymentId]);
  });

  it("tries a refused refund and an unsent letter again, and keeps the withdrawal meanwhile", async () => {
    const buyer = await buyerWithAddress();
    const chargeId = await buyer.buy("plus");
    await vi.waitFor(() => expect(shop.letters(addressOf(buyer))).toHaveLength(1));
    const [offer] = await offers(buyer);
    shop.faults.refunds = "refused";
    shop.mailDown(true);

    expect((await withdraw(buyer, offer?.paymentId)).status).toBe(200);
    await vi.waitFor(() => expect(shop.refusedLetters(addressOf(buyer))).toBe(1));
    await shop.followUp(20);
    expect(await buyer.plan()).toBe("free");
    expect(shop.returned(chargeId)).toBe(0);
    expect(shop.letters(addressOf(buyer))).toHaveLength(1);

    shop.faults.refunds = undefined;
    shop.mailDown(false);
    await shop.followUp(40);
    expect(shop.returned(chargeId)).toBe(500);
    expect(shop.letters(addressOf(buyer))).toHaveLength(2);
    expect(await withdrawalRepository.findByPayment(offer?.paymentId ?? 0)).toMatchObject({
      name: "Jana Nováková",
      confirmedAt: expect.any(Date),
    });
  });
});

describe("letters about money (e2e)", () => {
  it("confirms the order once, with the terms in the buyer's language of contract", async () => {
    const buyer = await buyerWithAddress();
    await buyer.call("GET", "/api/plan");
    await userRepository.updateInterfaceLang(buyer.userId, "cs");
    const chargeId = await buyer.buy("plus");
    await settle(buyer, chargeId);

    const [order] = await vi.waitFor(() => {
      const found = shop.letters(addressOf(buyer));
      expect(found).toHaveLength(1);
      return found;
    });
    expect(order?.subject).toBe("Vaše objednávka: Polyglot Monster Plus");
    expect(order?.text).toContain(chargeId);
    expect(order?.text).toContain("https://learn.test/plan/");
    expect(order?.text).toContain("Odstoupit od smlouvy");
    expect(order?.text).not.toMatch(/\{\w+\}/);
    expect(order?.attachments?.map(({ filename }) => filename)).toEqual(["terms-cs.txt"]);
    await vi.waitFor(async () =>
      expect((await paymentRepository.findByCharge("comgate", chargeId))?.confirmedAt).toBeInstanceOf(Date),
    );
    await shop.followUp(20);
    expect(shop.letters(addressOf(buyer))).toHaveLength(1);
  });

  it("names the difference that was paid and the full price that follows after an upgrade", async () => {
    const buyer = await buyerWithAddress();
    await buyer.buy("plus");
    await buyer.buy("pro");

    await vi.waitFor(() => expect(shop.letters(addressOf(buyer))).toHaveLength(2));
    const order = shop.letters(addressOf(buyer)).find(({ subject }) => subject.includes("Pro"));
    expect(order?.text).toContain("€5,");
    expect(order?.text).toContain("€10");
  });

  it("sends a receipt after every monthly charge", async () => {
    const buyer = await buyerWithAddress();
    await buyer.buy("plus");
    await vi.waitFor(() => expect(shop.letters(addressOf(buyer))).toHaveLength(1));

    await shop.nightAfterEnd(buyer);

    await vi.waitFor(() => expect(shop.letters(addressOf(buyer))).toHaveLength(2));
    const receipt = shop.letters(addressOf(buyer))[1];
    expect(receipt?.subject).toBe("Polyglot Monster Plus: your monthly payment");
    expect(receipt?.attachments).toBeUndefined();
  });

  it("opens the plan all the same when the mail is down, and writes later", async () => {
    const buyer = await buyerWithAddress();
    shop.mailDown(true);
    await buyer.buy("plus");
    expect(await buyer.plan()).toBe("plus");
    // The first attempt runs in the background: over before the mail works again, or it would count as a second letter.
    await vi.waitFor(() => expect(shop.refusedLetters(addressOf(buyer))).toBe(1));

    shop.mailDown(false);
    await shop.followUp(20);
    expect(shop.letters(addressOf(buyer))).toHaveLength(1);
  });
});
