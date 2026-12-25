/**
 * Momentum on the web, as in the bot (Task 81):
 * - a web translation credits `translate:<requestId>`, its auto-save `save:<entryId>`,
 *   a web rating `review:<entryId>:<day>` — the bot's keys, one journal;
 * - GET /api/progress is the bot's /progress screen in the learner's language.
 */
import { getDb, progressRepository, subscriptionRepository, vocabularyRepository } from "@polyglot/adapter-db";
import {
  createProgressService,
  DEFAULT_MOTIVATION_CONFIG,
  MATURE_INTERVAL_DAYS,
  type MotivationConfig,
  t,
} from "@polyglot/core";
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
    expect(empty).toMatchObject({ status: 200, body: { enabled: true, stats: [] } });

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
    expect(progress.status).toBe(200);
    const body = progress.body as { stats: string[]; level: number; title: string };
    expect(body.title).toContain("progress");
    expect(body.stats[0]).toContain("1");
    expect(body.level).toBeGreaterThanOrEqual(1);
    expect(progress.body).toMatchObject({ metrics: { stages: { new: 0, learning: 1, known: 0, mature: 0 } } });
  });
});

const NOW = new Date("2026-11-08T09:00:00.000Z");

async function harnessWithLadder(flags: Partial<MotivationConfig>) {
  const config = { ...DEFAULT_MOTIVATION_CONFIG, enabled: true, ...flags };
  const web = await createWebHarness({ settings: { getMotivationConfig: async () => config } });
  // The container's progress service reads the global settings row, which this lane must not flip.
  web.bot.services.progressService = createProgressService({
    progressRepository,
    getMotivationConfig: async () => config,
    getTimezone: async () => "UTC",
    countMatureWords: (userId) => vocabularyRepository.countMatureTranslations(userId, MATURE_INTERVAL_DAYS),
  });
  return web;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("web goal ladder", () => {
  it("is absent while hidden", async () => {
    const web = await harnessWithLadder({ progressGoalsEnabled: false });
    const telegramId = uniqueTelegramId();
    await arrangeOnboardedTranslator(telegramId);
    const { cookie } = await web.login(telegramId);

    const progress = await web.call(cookie, "GET", "/api/progress");

    expect(progress.body).toMatchObject({ enabled: true });
    expect(progress.body).not.toHaveProperty("ladder");
    expect(progress.body).toMatchObject({ metrics: { words: 0, due: 0 } });
    expect(progress.body).not.toHaveProperty("metrics.ladder");
  });

  it("shows the milestone, today's cards and the next step, and changes no plan", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const web = await harnessWithLadder({ progressGoalsEnabled: true });
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId);
    const { cookie } = await web.login(telegramId);

    const progress = (await web.call(cookie, "GET", "/api/progress")).body as {
      ladder: { lines: string[]; nearest: string | null };
      metrics: { ladder: unknown };
    };

    expect(progress.ladder.lines).toEqual([
      t("progressGoalMilestone", "en", { target: 10, remaining: 10 }),
      t("progressGoalDayTodo", "en", { reviews: 0, target: 5 }),
    ]);
    expect(progress.ladder.nearest).toBeTruthy();
    // The web draws these numbers; they must agree with the text lines above.
    expect(progress.metrics.ladder).toEqual({
      day: { reviews: 0, target: 5, done: false },
      week: { days: 0, target: 4, met: false },
      milestone: { target: 10, remaining: 10 },
    });
    expect(await subscriptionRepository.findActiveByUser(userId)).toBeNull();
  });
});
