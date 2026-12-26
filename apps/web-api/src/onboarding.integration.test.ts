/**
 * First login on the web for someone who never opened the bot:
 * languages → level → two short games → done, with an offer for the first day.
 * - the step is stored in the same `onboarding_step` the bot uses (1, 2, 3);
 * - reaching the games grants the onboarding trial once, as the bot's demo card does;
 * - the device's timezone becomes the new learner's own: daily limits, and the offer, end at their midnight;
 * - someone brought by a friend's link gets in with their languages alone, trial included; the rest stays in the
 *   first steps until they finish it, and finishing is not a second onboarding;
 * - a first step done anywhere, the bot included, is ticked; one the learner cannot open is not listed, and the app is
 *   not offered to a new account;
 * - the first words are ready-made ones of every studied language, the same after a reload, and can be kept in the
 *   dictionary even while the games themselves are closed to the learner;
 * - completing marks the account onboarded, so the bot skips its own onboarding;
 * - with a card checkout, the first month of Pro costs half until the first day is over, bought on the last screen or
 *   on the plan page; the trial's days are kept, every next month costs the full price, and nobody is charged another
 *   price than the page showed.
 */
import {
  getDb,
  paymentRepository,
  settingsAdapter,
  subscriptionRepository,
  userRepository,
} from "@polyglot/adapter-db";
import {
  addOneMonth,
  createHostedCheckoutService,
  type HostedPaymentProvider,
  PLAN_CURRENCY,
  type PlanLimitConfig,
  SettingsService,
} from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

interface FirstWord {
  starterId: string;
  answer: string;
  lang: string;
}
interface FirstWordsBody {
  words: { feed: { items: FirstWord[] }; snake: { items: FirstWord[] } } | null;
  audio: string;
}

const PRICES: Record<string, number> = { plus: 500, pro: 1000 };

/** The real catalogue, on sale. */
async function pricedCatalog(): Promise<PlanLimitConfig[]> {
  const real = await new SettingsService(settingsAdapter).getPlanLimits();
  return real.map((plan) =>
    PRICES[plan.name] ? { ...plan, isActive: true, priceUsdCents: PRICES[plan.name] ?? null } : plan,
  );
}

/** A card gateway that takes every payment and remembers what it was asked to charge. */
function fakeGateway() {
  const charged: number[] = [];
  const charge = (amountMinor: number) => {
    charged.push(amountMinor);
    return `W${Date.now()}-${Math.random().toString(36).slice(2)}`;
  };
  const provider: HostedPaymentProvider = {
    name: "comgate",
    renews: true,
    createCheckout: async ({ price }) => {
      const chargeId = charge(price.amountMinor);
      return { chargeId, redirectUrl: `https://pay.test/${chargeId}` };
    },
    fetchCharge: async () => ({ status: "paid" }),
    chargeRenewal: async (_first, { price }) => ({ chargeId: charge(price.amountMinor), status: "paid" }),
  };
  const checkout = createHostedCheckoutService({
    provider,
    payments: paymentRepository,
    subscriptions: subscriptionRepository,
    users: userRepository,
    priceOf: async (plan) => (PRICES[plan] ? { amountMinor: PRICES[plan] ?? 0, currency: PLAN_CURRENCY } : null),
  });
  return { charged, checkout };
}

describe("web onboarding", () => {
  it("walks a new learner through languages and a demo word, then marks them onboarded", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    const login = await web.login(telegramId);
    const me = login.body as { id: number; onboarded: boolean };
    expect(me.onboarded).toBe(false);
    const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) =>
      web.call(login.cookie, method, url, payload);
    const users = web.bot.services.userRepository;

    expect((await call("POST", "/api/onboarding/step", { step: "native" })).status).toBe(204);
    expect(
      (await call("PATCH", "/api/settings", { nativeLang: "en", interfaceLang: "en", timezone: "Asia/Tokyo" })).status,
    ).toBe(200);
    expect((await call("POST", "/api/onboarding/step", { step: "languages" })).status).toBe(204);
    expect((await call("PATCH", "/api/settings", { learningLangs: ["de"] })).status).toBe(200);
    expect((await users.findById(me.id))?.onboardingStep).toBe(2);
    // The device's timezone is taken once, for the new learner, and never over what is already there.
    await call("PATCH", "/api/settings", { nativeLang: "en", timezone: "Europe/Paris" });
    expect((await users.getSettings(me.id))?.timezone).toBe("Asia/Tokyo");

    expect((await call("PATCH", "/api/settings", { levels: { de: "A1" } })).status).toBe(200);
    expect((await call("POST", "/api/onboarding/step", { step: "demo" })).status).toBe(204);
    const { words } = (await call("GET", "/api/onboarding/words")).body as FirstWordsBody;
    expect(words?.feed.items).toHaveLength(3);
    // A reload finds the same words, not another three to learn.
    expect((await call("GET", "/api/onboarding/words")).body).toMatchObject({ words });
    expect((await call("POST", "/api/onboarding/step", { step: "bogus" })).status).toBe(400);

    const done = await call("POST", "/api/onboarding/complete");
    // Nothing is offered where nothing can be paid for.
    expect(done).toMatchObject({ status: 200, body: { trial: { days: 7 }, offer: null } });
    expect((await users.findById(me.id))?.onboarded).toBe(true);
    expect((await call("GET", "/api/me")).body).toMatchObject({ onboarded: true });
  });

  it("keeps a first word in the dictionary once, whichever games are open to the learner", async () => {
    const closed = { snake: "off", feed: "off" };
    const web = await createWebHarness({ settings: { getFeatureGroups: async () => closed } });
    const { cookie } = await web.login(uniqueTelegramId());
    await web.call(cookie, "PATCH", "/api/settings", { nativeLang: "ru" });
    await web.call(cookie, "PATCH", "/api/settings", { learningLangs: ["de", "cs"] });
    const { words } = (await web.call(cookie, "GET", "/api/onboarding/words")).body as FirstWordsBody;
    expect(new Set(words?.feed.items.map(({ lang }) => lang))).toEqual(new Set(["de", "cs"]));

    const [first] = words?.feed.items ?? [];
    const save = () =>
      web.call(cookie, "POST", "/api/onboarding/words", { id: first?.starterId, language: first?.lang });
    const saved = await save();
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };

    expect((await save()).body).toEqual({ entryId });
    expect((await web.call(cookie, "GET", `/api/dictionary/${entryId}`)).body).toMatchObject({
      original: first?.answer,
    });
    const unknown = { id: "no such word", language: "de" };
    expect((await web.call(cookie, "POST", "/api/onboarding/words", unknown)).status).toBe(404);
  });

  it("offers Pro for half the price on the first day, then charges the full price every month", async () => {
    const catalog = await pricedCatalog();
    const web = await createWebHarness({ settings: { getPlanLimits: async () => catalog } });
    const { charged, checkout } = fakeGateway();
    Object.assign(web.bot.services, { hostedCheckout: checkout });
    const login = await web.login(uniqueTelegramId());
    const { id } = login.body as { id: number };
    const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) =>
      web.call(login.cookie, method, url, payload);
    const buy = () => call("POST", "/api/plan/checkout", { plan: "pro", offer: true });

    await call("PATCH", "/api/settings", { nativeLang: "ru", timezone: "Asia/Tokyo" });
    await call("PATCH", "/api/settings", { learningLangs: ["de"] });
    await call("POST", "/api/onboarding/step", { step: "demo" });
    expect((await call("GET", "/api/plan")).body).toMatchObject({ offer: null });
    expect(await buy()).toMatchObject({ status: 409, body: { code: "offer_ended" } });

    // Act — onboarding is over: the offer is there, on the last screen and on the plan page alike
    const { offer } = (await call("POST", "/api/onboarding/complete")).body as { offer: { endsAt: string } };
    expect(offer).toMatchObject({ plan: "pro", firstMonthCents: 500, fullPriceCents: 1000, renews: true });
    expect(new Date(offer.endsAt).getTime()).toBeGreaterThan(Date.now());
    expect((await call("GET", "/api/plan")).body).toMatchObject({ offer });

    // Act — bought during the trial week
    const trial = await subscriptionRepository.findActiveByUser(id);
    const { url } = (await buy()).body as { url: string };
    expect(await checkout.settle(url.replace("https://pay.test/", ""))).toBe("granted");

    // Assert — half the price, and none of the trial's days are lost
    const bought = await subscriptionRepository.findActiveByUser(id);
    if (!trial || !bought) throw new Error("no subscription");
    expect(bought).toMatchObject({ plan: "pro", provider: "comgate" });
    expect(bought.currentPeriodEnd).toEqual(addOneMonth(trial.currentPeriodEnd));
    expect((await call("GET", "/api/plan")).body).toMatchObject({ offer: null });
    expect((await buy()).status).toBe(409);

    // Act — two months go by
    expect(await checkout.verifyRenewal(bought)).toMatchObject({ paid: true });
    expect(await checkout.verifyRenewal(bought)).toMatchObject({ paid: true });
    expect(charged).toEqual([500, 1000, 1000]);
  });

  it("takes the offer back once the first day is over, and sells for the price that was shown", async () => {
    const catalog = await pricedCatalog();
    const web = await createWebHarness({ settings: { getPlanLimits: async () => catalog } });
    const { charged, checkout } = fakeGateway();
    Object.assign(web.bot.services, { hostedCheckout: checkout });
    const login = await web.login(uniqueTelegramId());
    const { id } = login.body as { id: number };
    await web.call(login.cookie, "PATCH", "/api/settings", { nativeLang: "ru" });
    await web.call(login.cookie, "PATCH", "/api/settings", { learningLangs: ["de"] });
    await web.call(login.cookie, "POST", "/api/onboarding/complete");
    await getDb().$client`update users set onboarded_at = now() - interval '26 hours' where id = ${id}`;

    expect((await web.call(login.cookie, "GET", "/api/plan")).body).toMatchObject({ offer: null });
    const late = await web.call(login.cookie, "POST", "/api/plan/checkout", { plan: "pro", offer: true });
    expect(late).toMatchObject({ status: 409, body: { code: "offer_ended" } });
    expect(charged).toEqual([]);
    expect((await web.call(login.cookie, "POST", "/api/plan/checkout", { plan: "pro" })).status).toBe(200);
    expect(charged).toEqual([1000]);
  });

  it("lets a friend's guest in after the languages, and keeps the rest of the setup for later", async () => {
    const web = await createWebHarness();
    const login = await web.login(uniqueTelegramId());
    const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) =>
      web.call(login.cookie, method, url, payload);
    const quick = () => call("POST", "/api/onboarding/complete", { quick: true });
    const { id } = login.body as { id: number };

    expect(((await call("GET", "/api/settings")).body as { learningLangs: string[] }).learningLangs).toEqual([]);
    expect((await quick()).status).toBe(409);
    await call("PATCH", "/api/settings", { nativeLang: "ru", interfaceLang: "ru" });
    await call("PATCH", "/api/settings", { learningLangs: ["cs"] });
    expect(await quick()).toMatchObject({ status: 200, body: { trial: { days: 7 } } });
    const me = async () => (await call("GET", "/api/me")).body;
    expect(await me()).toMatchObject({ onboarded: true, firstSteps: { setupDone: false } });
    expect((await call("GET", "/api/onboarding")).body).toMatchObject({ onboarded: true, step: 2 });

    // Asked twice, it neither finishes the setup nor gives a second trial.
    await quick();
    expect(await me()).toMatchObject({ firstSteps: { setupDone: false } });
    expect((await call("POST", "/api/onboarding/complete")).status).toBe(200);
    expect(await me()).toMatchObject({ onboarded: true, firstSteps: { setupDone: true } });
    const subscriptions = await web.bot.services.subscriptionRepository?.findActiveByUser(id);
    expect(subscriptions?.provider).toBe("trial");
  });

  it("ticks the first steps done on the site and in the bot, and lists only those open to the learner", async () => {
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["de"] });
    const { cookie } = await web.login(telegramId);
    const me = async () => (await web.call(cookie, "GET", "/api/me")).body;

    // The level test is not open to everyone yet.
    const nothing = { setupDone: true, picked: false, levelTested: null, planBegun: null };
    expect(await me()).toMatchObject({ firstSteps: nothing, installOfferDue: false });

    const step = { mode: "pick", step: "finished", at: new Date().toISOString() };
    expect((await web.call(cookie, "POST", "/api/practice/steps", step)).status).toBe(204);
    expect(await me()).toMatchObject({ firstSteps: { ...nothing, picked: true } });

    await web.bot.services.userRepository.updateAudienceGroup(userId, "tester");
    expect(await me()).toMatchObject({ firstSteps: { levelTested: false, planBegun: false }, offersLevelTest: true });

    // The site says so with nothing else to store when the first stage of the day is opened.
    expect((await web.call(cookie, "PUT", "/api/path", { lang: "de" })).status).toBe(200);
    expect(await me()).toMatchObject({ firstSteps: { levelTested: false, planBegun: true } });
  });
});
