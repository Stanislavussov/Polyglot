/**
 * Spec — promo codes and personal access over the real app, bot and database (Task 95).
 *
 * 1. A learner on Free checks a code, activates it, and the closed feature opens for the days it names,
 *    in the website and the bot alike. A second try says "already" and spends nothing.
 * 2. A code with one place left goes to one of two people who race for it.
 * 3. Switched-off, unknown, overdue codes open nothing; a plan that has it all leaves the code unspent.
 * 4. The bot takes the same code from a link, before onboarding too, and from `/promo CODE`.
 * 5. The mentor opened on Free answers instead of meeting a limit of zero.
 * 6. Close to the end: one message to someone who used it; silence for someone who did not; two more weeks,
 *    once, for someone who studies; a line on the site, until closed, for someone without Telegram messages.
 * 7. After the end the feature is closed again.
 * 8. A code for a whole plan puts the person on it for its days: on both channels, added to the free week, never over
 *    a paid plan. Its days can be added to or ended by hand; at the end the nightly sweep returns them to Free with
 *    a fresh month of translations.
 */
import {
  momentumRepository,
  notificationDeliveryRepository,
  productEventRepository,
  promoRepository,
  userRepository,
} from "@polyglot/adapter-db";
import { createSubscriptionService, grantPaidPeriod, type PromoCode } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { runGrantEndingSweep } from "../../bot/src/subscriptions/grant-ending.wiring.js";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { messageUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness, type WebHarness } from "./test-helpers/web-harness.js";

const DAY = 24 * 60 * 60 * 1000;

async function arrangeCode(patch: Partial<PromoCode> = {}): Promise<string> {
  // Unique per test, like the telegram ids: codes are global.
  const code = `T-${uniqueTelegramId()}`;
  await promoRepository.createCode({
    code,
    features: patch.features ?? ["etymology"],
    limits: patch.limits ?? null,
    plan: patch.plan ?? null,
    days: patch.days === undefined ? 60 : patch.days,
    maxActivations: patch.maxActivations ?? null,
    validUntil: patch.validUntil ?? null,
  });
  return code;
}

async function learner(web: WebHarness, plan = "free") {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
  await userRepository.updateSubscriptionPlan(userId, plan);
  const { cookie } = await web.login(telegramId);
  return { telegramId, userId, cookie };
}

const activate = (web: WebHarness, cookie: string, code: string) =>
  web.call(cookie, "POST", "/api/promo/activate", { code });

const features = async (web: WebHarness, userId: number) => {
  const user = await userRepository.findById(userId);
  return [...(await web.bot.services.featureAccess!.listFeatures(user!))];
};

const texts = (web: WebHarness) =>
  web.bot.sent.filter((call) => call.method === "sendMessage").map((call) => String(call.payload.text));

/** A grant given 57 days ago that ends in three. */
async function arrangeEndingGrant(userId: number) {
  const now = new Date();
  return (await promoRepository.grantByHand(
    userId,
    { features: ["etymology"], limits: null, plan: null, days: 60 },
    new Date(now.getTime() - 57 * DAY),
  ))!;
}

function sweep(web: WebHarness) {
  const sendMessage = vi.fn(async (_chatId: number | string, _text: string) => ({ message_id: 1 }));
  const run = (now = new Date()) =>
    runGrantEndingSweep(
      { sendMessage } as unknown as Parameters<typeof runGrantEndingSweep>[0],
      { ...web.bot.services, momentumRepository, notificationDeliveryRepository },
      now,
    );
  // Other tests' grants may be ending in the same database: only this person's messages count.
  const to = (chatId: number) => sendMessage.mock.calls.filter(([id]) => id === chatId).map(([, text]) => text);
  return { run, to };
}

const useEtymology = (userId: number) =>
  productEventRepository.record({ userId, event: "feature.used", context: "etymology" });

describe("promo codes", () => {
  it("opens the feature for its days, on both channels, once per account", async () => {
    const web = await createWebHarness();
    const { userId, cookie } = await learner(web);
    const code = await arrangeCode();

    const checked = await web.call(cookie, "POST", "/api/promo/check", { code: ` ${code.toLowerCase()} ` });
    expect(checked).toEqual({ status: 200, body: { status: "open", plan: null, features: ["etymology"], days: 60 } });
    expect(await features(web, userId)).not.toContain("etymology");

    const first = (await activate(web, cookie, code)).body as { status: string; expiresAt: string };
    expect(first.status).toBe("granted");
    expect(Math.round((Date.parse(first.expiresAt) - Date.now()) / DAY)).toBe(60);
    expect(await features(web, userId)).toContain("etymology");
    expect((await web.call(cookie, "GET", "/api/plan")).body).toMatchObject({
      current: { name: "free" },
      personal: [{ features: ["etymology"], expiresAt: first.expiresAt }],
    });

    expect((await activate(web, cookie, code)).body).toMatchObject({ status: "already", expiresAt: first.expiresAt });
    expect((await promoRepository.findCode(code))?.activations).toBe(1);
  });

  it("gives the last place to one of two people who race for it", async () => {
    const web = await createWebHarness();
    const [one, two] = [await learner(web), await learner(web)];
    const code = await arrangeCode({ maxActivations: 1 });

    const answers = await Promise.all([activate(web, one.cookie, code), activate(web, two.cookie, code)]);

    expect(answers.map(({ body }) => (body as { status: string }).status).sort()).toEqual(["granted", "used_up"]);
  });

  it("opens nothing for a code that does not work, and spares one that would add nothing", async () => {
    const web = await createWebHarness();
    const { userId, cookie } = await learner(web);
    const off = await arrangeCode();
    await promoRepository.setCodeActive(off, false);
    const overdue = await arrangeCode({ validUntil: new Date(Date.now() - DAY) });

    expect((await activate(web, cookie, off)).body).toEqual({ status: "unknown" });
    expect((await activate(web, cookie, "NO-SUCH-CODE")).body).toEqual({ status: "unknown" });
    expect((await activate(web, cookie, overdue)).body).toEqual({ status: "expired" });
    expect(await promoRepository.listOpenGrants(userId, new Date())).toEqual([]);

    const pro = await learner(web, "pro");
    const code = await arrangeCode();
    expect((await activate(web, pro.cookie, code)).body).toEqual({
      status: "included",
      plan: null,
      features: ["etymology"],
    });
    expect((await promoRepository.findCode(code))?.activations).toBe(0);
  });

  it("takes the code in the bot: from a link before onboarding, and typed by hand", async () => {
    const web = await createWebHarness();
    const newcomer = uniqueTelegramId();
    const code = await arrangeCode();

    await web.bot.dispatch(messageUpdate({ chatId: newcomer, fromId: newcomer, text: `/start promo_${code}` }));
    const userId = await userRepository.findIdByTelegramId(newcomer);
    expect(await features(web, userId!)).toContain("etymology");
    expect(texts(web)[0]).toContain("🎁");
    // The first steps still follow.
    expect(web.bot.sent.filter((call) => call.method === "sendMessage").length).toBeGreaterThan(1);

    web.bot.reset();
    const typist = await learner(web);
    await web.bot.dispatch(
      messageUpdate({ chatId: typist.telegramId, fromId: typist.telegramId, text: `/promo ${code}` }),
    );
    expect(await features(web, typist.userId)).toContain("etymology");
    expect(texts(web).at(-1)).toContain("🎁");
  });

  it("lets the mentor opened on Free answer", async () => {
    const web = await createWebHarness({
      ai: { generateChat: vi.fn(async () => "Sure.") },
    });
    const { cookie } = await learner(web);
    const ask = () => web.call(cookie, "POST", "/api/mentor/chat", { question: "Why?", history: [] });
    expect((await ask()).status).toBe(403);
    await activate(web, cookie, await arrangeCode({ features: ["mentor"] }));
    expect((await ask()).status).toBe(200);
  });
});

describe("access that is running out", () => {
  it("is mentioned once, with the person's own numbers, and closes by itself", async () => {
    const web = await createWebHarness();
    const { userId, telegramId } = await learner(web);
    await arrangeEndingGrant(userId);
    for (let i = 0; i < 3; i++) await useEtymology(userId);
    const { run, to } = sweep(web);

    await run();
    await run();

    expect(to(telegramId)).toHaveLength(1);
    expect(to(telegramId)[0]).toMatch(/stay with you[\s\S]*3×[\s\S]*Plus/);
    expect(await promoRepository.listOpenGrants(userId, new Date(Date.now() + 4 * DAY))).toEqual([]);
  });

  it("goes unmentioned when it was never used, or when a plan bought since keeps it", async () => {
    const web = await createWebHarness();
    const idle = await learner(web);
    await arrangeEndingGrant(idle.userId);
    const subscriber = await learner(web, "plus");
    await arrangeEndingGrant(subscriber.userId);
    await useEtymology(subscriber.userId);
    const { run, to } = sweep(web);

    await run();

    expect(to(idle.telegramId)).toEqual([]);
    expect(to(subscriber.telegramId)).toEqual([]);
  });

  it("lasts two more weeks, once, for someone who studies", async () => {
    const web = await createWebHarness();
    const { userId, telegramId } = await learner(web);
    const grant = await arrangeEndingGrant(userId);
    await useEtymology(userId);
    for (let i = 0; i < 30; i++) {
      await momentumRepository.recordEvent({
        userId,
        kind: "save",
        weight: 1,
        occurredAt: new Date(),
        dedupeKey: `save:promo-${userId}-${i}`,
      });
    }
    const { run, to } = sweep(web);

    await run();

    const [open] = await promoRepository.listOpenGrants(userId, new Date());
    expect(open?.expiresAt?.getTime()).toBe(grant.expiresAt!.getTime() + 14 * DAY);
    expect(to(telegramId)).toHaveLength(1);

    // Fourteen days later: still studying, but the gift was given; now comes the one ending message.
    await run(new Date(Date.now() + 14 * DAY));
    expect((await promoRepository.listOpenGrants(userId, new Date()))[0]?.expiresAt).toEqual(open?.expiresAt);
    expect(to(telegramId)).toHaveLength(2);
  });

  it("stays a date on the Plan page for someone who turned bot messages off", async () => {
    const web = await createWebHarness();
    const { userId, telegramId, cookie } = await learner(web);
    await web.bot.services.notificationRepository.disableNotifications(userId);
    const grant = await arrangeEndingGrant(userId);
    await useEtymology(userId);
    const { run, to } = sweep(web);

    await run();

    expect(to(telegramId)).toEqual([]);
    expect((await web.call(cookie, "GET", "/api/plan")).body).toMatchObject({
      personal: [{ features: ["etymology"], expiresAt: grant.expiresAt!.toISOString() }],
    });
  });
});

describe("a whole plan for some days", () => {
  const plan = async (userId: number) => (await userRepository.findById(userId))?.subscriptionPlan;
  const renewals = (web: WebHarness, now: Date) =>
    createSubscriptionService({
      payment: { createCheckout: vi.fn(), verifyRenewal: vi.fn(async () => ({ paid: true })) } as never,
      subscriptions: web.bot.services.subscriptionRepository!,
      users: userRepository,
    }).processRenewals(now);

  it("opens the plan on both channels, shows its end, and returns to Free without a charge", async () => {
    const web = await createWebHarness();
    const { userId, cookie, telegramId } = await learner(web);
    const code = await arrangeCode({ plan: "pro", features: [], days: 60 });

    expect((await web.call(cookie, "POST", "/api/promo/check", { code })).body).toMatchObject({
      status: "open",
      plan: "Pro",
      features: expect.arrayContaining(["etymology", "voiceInput"]),
      days: 60,
    });
    expect(await plan(userId)).toBe("free");

    const first = (await activate(web, cookie, code)).body as { status: string; plan: string; expiresAt: string };
    expect(first).toMatchObject({ status: "granted", plan: "Pro" });
    expect(await plan(userId)).toBe("pro");
    const page = (await web.call(cookie, "GET", "/api/plan")).body as {
      personal: unknown[];
      plans: { name: string; buyable: boolean }[];
    };
    expect(page).toMatchObject({ current: { name: "pro", periodEnd: first.expiresAt, trial: false }, personal: [] });
    // The gift may be continued by paying; a cheaper plan would only take it away.
    expect(page.plans.find(({ name }) => name === "pro")?.buyable).toBe(true);
    expect(page.plans.find(({ name }) => name === "plus")?.buyable).toBe(false);
    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: `/promo ${code}` }));
    expect(texts(web).at(-1)).toContain("Pro");

    await renewals(web, new Date(Date.parse(first.expiresAt) + 1000));
    expect(await plan(userId)).toBe("free");
    const end = await web.bot.services.subscriptionRepository!.findUnbilledEnd(userId);
    expect(end?.toISOString()).toBe(first.expiresAt);
  });

  it("is added to the free first week, and to a gift of the same plan", async () => {
    const web = await createWebHarness();
    const { userId, cookie } = await learner(web, "pro");
    const trialEnd = new Date(Date.now() + 5 * DAY);
    await web.bot.services.subscriptionRepository!.create({
      userId,
      plan: "pro",
      provider: "trial",
      currentPeriodEnd: trialEnd,
    });
    const give = async () =>
      (await activate(web, cookie, await arrangeCode({ plan: "plus", features: [], days: 30 }))).body;

    expect(await give()).toMatchObject({ expiresAt: new Date(trialEnd.getTime() + 30 * DAY).toISOString() });
    expect(await give()).toMatchObject({ expiresAt: new Date(trialEnd.getTime() + 60 * DAY).toISOString() });
    expect(await plan(userId)).toBe("plus");
    expect(await promoRepository.listOpenGrants(userId, new Date())).toHaveLength(1);
  });

  it("leaves a paid plan alone and the code unspent, in the bot too", async () => {
    const web = await createWebHarness();
    const { userId, cookie, telegramId } = await learner(web, "plus");
    const paidUntil = new Date(Date.now() + 20 * DAY);
    await web.bot.services.subscriptionRepository!.create({
      userId,
      plan: "plus",
      provider: "comgate",
      currentPeriodEnd: paidUntil,
    });
    const code = await arrangeCode({ plan: "pro", features: [], days: 60 });

    expect((await activate(web, cookie, code)).body).toEqual({ status: "has_plan", plan: "Plus" });
    await web.bot.dispatch(messageUpdate({ chatId: telegramId, fromId: telegramId, text: `/promo ${code}` }));
    expect(texts(web).at(-1)).toContain("Plus");
    expect((await promoRepository.findCode(code))?.activations).toBe(0);
    expect(await plan(userId)).toBe("plus");
    expect((await web.bot.services.subscriptionRepository!.findActiveByUser(userId))?.currentPeriodEnd).toEqual(
      paidUntil,
    );
  });

  it("opens one period when two gifts land at once", async () => {
    const web = await createWebHarness();
    const { userId, cookie } = await learner(web);
    const codes = await Promise.all([1, 2].map(() => arrangeCode({ plan: "pro", features: [], days: 30 })));

    await Promise.all(codes.map((code) => activate(web, cookie, code)));

    const [open, ...rest] = await promoRepository.listOpenGrants(userId, new Date());
    expect(rest).toEqual([]);
    expect(Math.round((open!.expiresAt!.getTime() - Date.now()) / DAY)).toBe(60);
  });

  it("is prolonged and ended by hand", async () => {
    const web = await createWebHarness();
    const { userId } = await learner(web);
    const now = new Date();
    const terms = { plan: "pro" as const, features: [], limits: null, days: 60 };
    const grant = (await promoRepository.grantByHand(userId, terms, now))!;
    const active = () => web.bot.services.subscriptionRepository!.findActiveByUser(userId);

    const longer = await promoRepository.prolongGrant(userId, grant.id, 30, now);
    expect(longer?.expiresAt).toEqual(new Date(now.getTime() + 90 * DAY));
    expect((await active())?.currentPeriodEnd).toEqual(longer?.expiresAt);

    expect(await promoRepository.endGrant(userId, grant.id, now)).toBe(true);
    expect(await active()).toBeNull();
    expect(await plan(userId)).toBe("free");
    expect(await promoRepository.endGrant(userId, grant.id, now)).toBe(false);
  });

  it("is mentioned by the plan's name before it ends, unless the plan was bought", async () => {
    const web = await createWebHarness();
    const [user, buyer] = [await learner(web), await learner(web)];
    const terms = { plan: "pro" as const, features: [], limits: null, days: 60 };
    const given = new Date(Date.now() - 57 * DAY);
    for (const { userId } of [user, buyer]) {
      await promoRepository.grantByHand(userId, terms, given);
      await useEtymology(userId);
    }
    const giftEnd = new Date(given.getTime() + 60 * DAY);
    const bought = await grantPaidPeriod(
      { subscriptions: web.bot.services.subscriptionRepository!, users: userRepository },
      { userId: buyer.userId, plan: "pro", provider: "comgate", externalId: null },
      new Date(),
    );
    expect(bought.currentPeriodEnd.getTime()).toBeGreaterThan(giftEnd.getTime() + 27 * DAY);
    const { run, to } = sweep(web);

    await run();
    await run();

    expect(to(user.telegramId)).toHaveLength(1);
    expect(to(user.telegramId)[0]).toMatch(/Open until[\s\S]*Pro/);
    expect(to(buyer.telegramId)).toEqual([]);
  });
});

describe("what the admin panel reads", () => {
  it("counts who studied two weeks after the end and who bought a plan", async () => {
    const web = await createWebHarness();
    const [stayed, left] = [await learner(web), await learner(web)];
    const code = await arrangeCode({ days: 1 });
    const longAgo = new Date(Date.now() - 40 * DAY);
    for (const { userId } of [stayed, left]) await promoRepository.activate(userId, code, longAgo);
    const now = new Date();
    await momentumRepository.applySnapshot(stayed.userId, { lastSeenAt: now, updatedAt: now });
    await web.bot.services.subscriptionRepository!.create({
      userId: stayed.userId,
      plan: "plus",
      provider: "mock",
      providerSubscriptionId: null,
      currentPeriodEnd: new Date(Date.now() + 30 * DAY),
    } as never);

    const row = (await promoRepository.listCodes(now)).find((item) => item.code === code);

    expect(row).toMatchObject({ activations: 2, endedLongAgo: 2, stillStudying: 1, bought: 1 });
  });
});
