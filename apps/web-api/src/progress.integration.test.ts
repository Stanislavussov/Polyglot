/**
 * Momentum on the web, as in the bot (Task 81):
 * - a web translation credits `translate:<requestId>`, its auto-save `save:<entryId>`,
 *   a web rating `review:<entryId>:<day>` — the bot's keys, one journal;
 * - GET /api/progress gives three figures of what was done;
 * - achievements for days of study come with /api/me, on the morning after.
 */
import { getDb, momentumRepository } from "@polyglot/adapter-db";
import { DEFAULT_MOTIVATION_CONFIG } from "@polyglot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

function momentumKeys(userId: number): Promise<{ kind: string; dedupe_key: string }[]> {
  return getDb().$client<{ kind: string; dedupe_key: string }[]>`
    select kind, dedupe_key from momentum_events where user_id = ${userId} order by id asc
  `;
}

describe("web momentum", () => {
  it("credits translate, save and review, and shows the progress screen", async () => {
    const web = await createWebHarness({
      ai: deterministicTranslateAi(),
      settings: { getMotivationConfig: async () => ({ ...DEFAULT_MOTIVATION_CONFIG, enabled: true }) },
    });
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"] });
    const { cookie } = await web.login(telegramId);

    const empty = await web.call(cookie, "GET", "/api/progress");
    expect(empty).toMatchObject({ status: 200, body: { enabled: true, known: 0, learning: 0, activeDays: 0 } });

    const { saveToken } = (await web.call(cookie, "POST", "/api/translate", { text: "hello" })).body as {
      saveToken: string;
    };
    const translated = {
      savedEntryId: (
        (await web.call(cookie, "POST", "/api/translate/save", { token: saveToken })).body as { entryId: number }
      ).entryId,
    };
    const rated = await web.call(cookie, "POST", `/api/review/${translated.savedEntryId}`, { rating: "good" });
    expect(rated.status).toBe(200);
    // The first recall of a new word is a visible step: it is now being learned.
    expect(rated.body).toMatchObject({ stageUp: "learning" });

    const keys = await momentumKeys(userId);
    expect(keys.map((k) => k.kind)).toEqual(["translate", "save", "review"]);
    expect(keys[1]!.dedupe_key).toBe(`save:${translated.savedEntryId}`);
    expect(keys[2]!.dedupe_key).toMatch(new RegExp(`^review:${translated.savedEntryId}:`));

    const progress = await web.call(cookie, "GET", "/api/progress");
    expect(progress).toEqual({ status: 200, body: { enabled: true, known: 0, learning: 1, activeDays: 1 } });
  });
});

const NOW = new Date("2026-11-08T09:00:00.000Z");

afterEach(() => {
  vi.useRealTimers();
});

describe("achievements for days of study", () => {
  it("greet the learner once, the morning after the third day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const web = await createWebHarness();
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId);
    const { cookie } = await web.login(telegramId);
    const newRewards = async () =>
      ((await web.call(cookie, "GET", "/api/me")).body as { newRewards: string[] }).newRewards;
    const study = (day: string) =>
      momentumRepository.recordEvent({
        userId,
        kind: "review",
        weight: 1,
        occurredAt: new Date(`${day}T08:30:00Z`),
        dedupeKey: `review:1:${day}`,
      });

    for (const day of ["2026-11-02", "2026-11-05", "2026-11-08"]) await study(day);
    expect(await newRewards()).toEqual([]);
    vi.setSystemTime(new Date("2026-11-09T09:00:00Z"));
    expect(await newRewards()).toEqual(["study_torch"]);
    expect((await web.call(cookie, "GET", "/api/rewards")).body).toMatchObject({ earned: ["study_torch"] });
    await web.call(cookie, "POST", "/api/rewards/seen");
    expect(await newRewards()).toEqual([]);
  });
});
