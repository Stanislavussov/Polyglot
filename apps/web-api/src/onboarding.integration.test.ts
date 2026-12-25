/**
 * First login on the web for someone who never opened the bot — the bot's onboarding:
 * native language → learning languages → demo on a hook word → done.
 * - the step is stored in the same `onboarding_step` the bot uses (1, 2, 3);
 * - reaching the demo grants the onboarding trial once, as the bot does;
 * - the device's timezone becomes the new learner's own: daily limits end at their midnight;
 * - someone brought by a friend's link gets in with their languages alone, trial included; the rest stays in the
 *   first steps until they finish it, and finishing is not a second onboarding;
 * - a first step done anywhere, the bot included, is ticked; one the learner cannot open is not listed, and the app is
 *   not offered to a new account;
 * - every demo word of every language comes with its whole card, as the translator shows it: meaning, examples,
 *   synonyms, sound and Save, so a tap asks the AI for nothing;
 * - a demo word saved from its card is in the dictionary like any other;
 * - completing marks the account onboarded, so the bot skips its own onboarding.
 */
import { getHookWordLanguages } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

interface Demo {
  hookWords: Record<string, string[]>;
  demoCards: {
    sourceLang: string;
    original: string;
    nativeMeaning: string;
    saveToken: string;
    savedEntryId: number | null;
    sourceUsage: { synonyms: string[]; examples: { native: string | null }[] } | null;
    translations: { lang: string; text: string }[];
  }[];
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

    const raw = await call("GET", "/api/onboarding");
    const status = raw.body as { hookWords: Record<string, string[]> };
    expect(status.hookWords.de).toHaveLength(3);

    expect((await call("POST", "/api/onboarding/step", { step: "demo" })).status).toBe(204);
    expect((await call("POST", "/api/onboarding/step", { step: "bogus" })).status).toBe(400);

    const done = await call("POST", "/api/onboarding/complete");
    expect(done).toMatchObject({ status: 200, body: { trial: { days: 7 } } });
    expect((await users.findById(me.id))?.onboarded).toBe(true);
    expect((await call("GET", "/api/me")).body).toMatchObject({ onboarded: true });
  });

  it("has a whole card ready for every demo word, in the learner's native language first", async () => {
    const web = await createWebHarness();
    const login = await web.login(uniqueTelegramId());
    const all = getHookWordLanguages();
    for (const lang of all) {
      const nativeLang = lang === "ru" ? "kk" : "ru";
      const others = all.filter((code) => code !== lang && code !== nativeLang);
      // Four learning languages at most: every pair is met in three turns.
      for (let i = 0; i < others.length; i += 3) {
        const more = others.slice(i, i + 3);
        const learningLangs = [lang, ...more];
        await web.call(login.cookie, "PATCH", "/api/settings", { nativeLang });
        expect((await web.call(login.cookie, "PATCH", "/api/settings", { learningLangs })).status).toBe(200);
        const { hookWords, demoCards } = (await web.call(login.cookie, "GET", "/api/onboarding")).body as Demo;
        expect(hookWords[lang]?.length).toBeGreaterThanOrEqual(2);
        for (const word of hookWords[lang] ?? []) {
          const name = `${lang}: ${word}`;
          const card = demoCards.find((c) => c.sourceLang === lang && c.original === word);
          expect(card, name).toMatchObject({
            emoji: expect.stringMatching(/./),
            nativeMeaning: expect.stringMatching(/./),
            saveToken: expect.any(String),
            etymologyEligible: true,
            audio: { langs: expect.arrayContaining([lang]) },
            // Every part is on the card already: opening one asks the AI for nothing.
            deferredDetails: [],
          });
          expect(card?.sourceUsage?.synonyms.length, name).toBeGreaterThan(0);
          expect(card?.sourceUsage?.examples, name).toHaveLength(2);
          for (const example of card?.sourceUsage?.examples ?? []) expect(example.native, name).toBeTruthy();
          expect(card?.translations.map((line) => line.lang)).toEqual([nativeLang, ...more]);
          for (const line of card?.translations ?? []) expect(line.text, name).toBeTruthy();
        }
      }
    }
  });

  it("saves a demo word from its card, whole, and shows it saved on the next visit", async () => {
    const web = await createWebHarness();
    const { cookie } = await web.login(uniqueTelegramId());
    await web.call(cookie, "PATCH", "/api/settings", { nativeLang: "ru" });
    await web.call(cookie, "PATCH", "/api/settings", { learningLangs: ["en", "de"] });
    const demo = async () => (await web.call(cookie, "GET", "/api/onboarding")).body as Demo;
    const [card] = (await demo()).demoCards;
    expect(card?.savedEntryId).toBeNull();

    const saved = await web.call(cookie, "POST", "/api/translate/save", { token: card?.saveToken });
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };

    expect((await web.call(cookie, "GET", `/api/dictionary/${entryId}`)).body).toMatchObject({
      original: card?.original,
      nativeMeaning: card?.nativeMeaning,
    });
    expect((await demo()).demoCards[0]?.savedEntryId).toBe(entryId);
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
    expect((await call("GET", "/api/onboarding")).body).toMatchObject({
      step: 2,
      hookWords: { cs: expect.any(Array) },
    });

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
