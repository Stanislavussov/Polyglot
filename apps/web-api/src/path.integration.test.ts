/**
 * The level test on the site (Task 100), through the real routes against Postgres:
 * - the Path is kept to testers and the admin: for anyone else every route is refused and the start page offers nothing;
 * - the server never says which option is right; the last answer stores the result, and sent again stores nothing more;
 * - the real level is its own fact: the goal level in the settings stays as it was;
 * - a language the learner does not learn, and answers that fit no test, are refused;
 * - the bot shows the result taken on the site: one set of rules, one result.
 */
import { placementRepository, userRepository } from "@polyglot/adapter-db";
import { placementSummary } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { callbackQueryUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

async function setUp(audience: "admin" | "tester" | "product") {
  const web = await createWebHarness();
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["en", "de"] });
  await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
  return { web, telegramId, userId, call };
}

describe("web level test", () => {
  it("is closed to a learner", async () => {
    const { call, userId } = await setUp("product");
    expect(await call("GET", "/api/path")).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect((await call("POST", "/api/path/level", { lang: "en", answers: "new" })).status).toBe(403);
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: false, access: { path: "off" } });
    expect(await placementRepository.latest(userId)).toEqual([]);
  });

  it.each(["tester", "admin"] as const)("is taken by a %s, and its result is the same in the bot", async (audience) => {
    const { web, telegramId, call, userId } = await setUp(audience);
    const goals = await userRepository.getLanguageLevels(userId);
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: true });

    const first = await call("POST", "/api/path/level", { lang: "en", answers: "" });
    expect(first).toMatchObject({ status: 200, body: { status: "ask" } });
    const { questions } = first.body as { questions: object[] };
    expect(questions).toHaveLength(4);
    for (const question of questions) expect(Object.keys(question).sort()).toEqual(["id", "options", "sentence"]);

    const range = { from: null, to: "A1" } as const;
    const lang = (await userRepository.getSettings(userId))?.interfaceLang === "ru" ? "ru" : "en";
    const summary = placementSummary(range, lang);
    for (let sent = 0; sent < 2; sent++) {
      const last = await call("POST", "/api/path/level", { lang: "en", answers: "xxxxxxxx" });
      expect(last).toEqual({ status: 200, body: { status: "done", ...summary } });
    }
    const [stored] = await placementRepository.latest(userId);
    expect(stored).toMatchObject({ lang: "en", ...range, answers: "xxxxxxxx" });
    expect(stored?.missed).toHaveLength(8);

    expect((await call("GET", "/api/path")).body).toEqual({
      languages: [
        { lang: "en", level: summary, opensAt: null },
        { lang: "de", level: null, opensAt: null },
      ],
    });
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: false });
    expect(await userRepository.getLanguageLevels(userId)).toEqual(goals);

    await web.bot.dispatch(
      callbackQueryUpdate({ chatId: telegramId, fromId: telegramId, messageId: 1, data: "lvt:en" }),
    );
    const shown = web.bot.sent.find((sent) => sent.method === "editMessageText");
    expect(String(shown?.payload.text)).toContain(summary.title);
  });

  it("refuses what is no test of this learner", async () => {
    const { call, userId } = await setUp("admin");
    for (const payload of [
      { lang: "fr", answers: "" },
      { lang: "en", answers: "9" },
      { lang: "en", answers: "xxxxxxxxx" },
      {},
    ]) {
      expect((await call("POST", "/api/path/level", payload)).status).toBe(400);
    }
    expect(await placementRepository.latest(userId)).toEqual([]);
  });
});
