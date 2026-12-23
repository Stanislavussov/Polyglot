/**
 * Spec — dealing a game to a learner with an empty dictionary:
 *
 * 1. Any level and any studied language gives a full game of ready-made words, clued in the native language.
 * 2. The same day deals the same words; words already played come after the ones not played yet.
 */
import { describe, expect, it } from "vitest";
import { getSupportedLangs } from "../i18n/i18n.js";
import { SNAKE_ITEMS_PER_GAME } from "./pick.js";
import { startWordSnake, type WordSnakeDeps } from "./service.js";

const NOW = new Date("2026-12-23T10:00:00Z");
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

function newcomer(learning: string, level: string): WordSnakeDeps {
  const settings = { nativeLang: learning === "ru" ? "en" : "ru", learningLangs: [learning] };
  return {
    vocabularyRepository: { findDueForSrs: async () => [], findAheadForSrs: async () => [] },
    userRepository: {
      getSettings: async () => settings,
      getLanguageLevels: async () => [{ languageCode: learning, proficiencyLevel: level }],
    },
    languageCache: { getAllLangs: () => [] },
  } as unknown as WordSnakeDeps;
}

describe("startWordSnake for an empty dictionary", () => {
  it.each(LEVELS)("deals a full game of ready-made words at %s in every language", async (level) => {
    for (const lang of getSupportedLangs()) {
      const game = await startWordSnake(newcomer(lang, level), 7, NOW);
      expect(game?.items, lang).toHaveLength(SNAKE_ITEMS_PER_GAME);
      expect(game?.items.every((item) => item.entryId === null && item.starterId && item.clueLang)).toBe(true);
    }
  });

  it("repeats itself within a day and brings other words after the played ones", async () => {
    const first = await startWordSnake(newcomer("de", "A2"), 7, NOW);
    expect(await startWordSnake(newcomer("de", "A2"), 7, NOW)).toEqual(first);
    const played = first?.items.flatMap((item) => item.starterId ?? []) ?? [];
    const second = await startWordSnake(newcomer("de", "A2"), 7, NOW, { seenStarters: played });
    expect(second?.items.some((item) => played.includes(item.starterId ?? ""))).toBe(false);
  });
});
