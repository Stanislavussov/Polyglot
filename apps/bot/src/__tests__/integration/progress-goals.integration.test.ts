/**
 * Goal ladder on `/progress` — grammY e2e integration test: the command through the
 * real dispatcher against real Postgres.
 *
 * The ladder's switch lives in the global `system_settings` row, which this lane
 * must not flip (two workers share one database). The test therefore swaps
 * `services.progressService` for one built on the real repository with its own
 * flags, and gives the harness's settings port `enabled` for the screen itself —
 * the same route `momentum-surfaces.integration.test.ts` takes.
 */
import {
  getDb,
  getLang,
  momentumEvents,
  progressRepository,
  subscriptionRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import {
  createProgressService,
  DEFAULT_MOTIVATION_CONFIG,
  MATURE_INTERVAL_DAYS,
  type MotivationConfig,
  t,
} from "@polyglot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import { type CapturedCall, createBotHarness, messageUpdate } from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";

const NOW = new Date("2026-11-08T09:00:00.000Z");

function configWith(flags: Partial<MotivationConfig>): MotivationConfig {
  return { ...DEFAULT_MOTIVATION_CONFIG, enabled: true, ...flags };
}

function harnessWith(flags: Partial<MotivationConfig>) {
  const harness = createBotHarness({ settings: { getMotivationConfig: async () => configWith(flags) } });
  harness.services.progressService = createProgressService({
    progressRepository,
    getMotivationConfig: async () => configWith(flags),
    getTimezone: async () => "UTC",
    countMatureWords: (userId) => vocabularyRepository.countMatureTranslations(userId, MATURE_INTERVAL_DAYS),
  });
  return harness;
}

function sentTexts(sent: CapturedCall[]): string[] {
  return sent
    .filter((call) => call.method === "sendMessage")
    .map((call) => String((call.payload as { text?: string }).text ?? ""));
}

async function seedWord(userId: number): Promise<void> {
  const source = getLang("en");
  const target = getLang("cs");
  if (!source || !target) throw new Error("language cache is not loaded (en/cs missing)");
  await vocabularyRepository.create(userId, {
    original: `progress-word-${userId}`,
    sourceLangId: source.id,
    inputType: "word",
    unverified: false,
    translations: [{ targetLangId: target.id, text: `slovo-${userId}`, details: { synonyms: [], examples: [] } }],
  });
}

/** `count` cards reviewed on each of the given days. */
async function seedReviews(userId: number, days: string[], count: number): Promise<void> {
  await getDb()
    .insert(momentumEvents)
    .values(
      days.flatMap((day) =>
        Array.from({ length: count }, (_, index) => ({
          userId,
          kind: "review" as const,
          weight: 3,
          occurredAt: new Date(`${day}T08:0${index}:00.000Z`),
          dedupeKey: `seed:review:${day}:${index}`,
        })),
      ),
    );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("/progress goal ladder (integration)", () => {
  async function openProgress(flags: Partial<MotivationConfig>, reviewDays: string[]) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const harness = harnessWith(flags);
    const id = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(id);
    await seedWord(userId);
    if (reviewDays.length > 0) await seedReviews(userId, reviewDays, 5);
    await harness.dispatch(messageUpdate({ chatId: id, fromId: id, text: "/progress" }));
    // A new chat also gets the one-time keyboard hint, so the screen is picked by its title.
    const screens = sentTexts(harness.sent).filter((text) => text.includes(t("progressTitle", "en")));
    return { userId, screens };
  }

  it("shows the milestone, today's cards and the next step in one message, and changes no plan", async () => {
    const { userId, screens } = await openProgress({ progressGoalsEnabled: true }, []);

    expect(screens).toHaveLength(1);
    expect(screens[0]).toContain(t("progressGoalMilestone", "en", { target: 10, remaining: 10 }));
    expect(screens[0]).toContain(t("progressGoalDayTodo", "en", { reviews: 0, target: 5 }));
    expect(screens[0]).toContain("👉");
    expect(await subscriptionRepository.findActiveByUser(userId)).toBeNull();
  });

  it("ends on the finished day when today and the week are done", async () => {
    const { screens } = await openProgress({ progressGoalsEnabled: true }, [
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
      "2026-11-08",
    ]);

    expect(screens[0]?.endsWith(t("progressGoalDayDone", "en"))).toBe(true);
  });

  it("shows the old screen while the ladder is hidden", async () => {
    const { screens } = await openProgress({ progressGoalsEnabled: false }, []);

    expect(screens).toHaveLength(1);
    expect(screens[0]).not.toContain(t("progressGoalDayTodo", "en", { reviews: 0, target: 5 }));
  });
});
