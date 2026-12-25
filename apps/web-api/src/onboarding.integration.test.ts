/**
 * First login on the web for someone who never opened the bot — the bot's onboarding:
 * native language → learning languages → demo on a hook word → done.
 * - the step is stored in the same `onboarding_step` the bot uses (1, 2, 3);
 * - reaching the demo grants the onboarding trial once, as the bot does;
 * - the device's timezone becomes the new learner's own: daily limits end at their midnight;
 * - someone brought by a friend's link gets in with their languages alone, trial included; the rest stays in the
 *   first steps until they finish it, and finishing is not a second onboarding;
 * - completing marks the account onboarded, so the bot skips its own onboarding.
 */
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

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
});
