/**
 * Spec — dealing a game of "Feed the monster":
 *
 * 1. With an empty dictionary any level and any studied language gives a full game of ready-made words.
 * 2. Exactly one option of an order is right: no trap is the answer again, nor another word for the same clue.
 * 3. A learner of several languages is asked in all of them, one word once, and meets the same word in another language as a trap.
 * 4. Own words come before ready-made ones; words missed earlier come first of all; words already played come last.
 * 5. Only a word up for review is marked due.
 */
import { describe, expect, it } from "vitest";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import { getSupportedLangs } from "../i18n/i18n.js";
import { sameMeaning } from "./options.js";
import { FEED_ITEMS_PER_GAME, startWordFeed, type WordFeedDeps } from "./service.js";
import type { FeedSession } from "./session.js";

const NOW = new Date("2026-12-23T10:00:00Z");
const LANG_ID: Record<string, number> = { ru: 1, de: 2, cs: 3 };

function learner(
  learningLangs: string[],
  {
    level = "A1",
    due = [],
    ahead = [],
  }: { level?: string; due?: SrsDueVocabularyCard[]; ahead?: SrsDueVocabularyCard[] } = {},
): WordFeedDeps {
  return {
    vocabularyRepository: { findDueForSrs: async () => due, findAheadForSrs: async () => ahead },
    userRepository: {
      getSettings: async () => ({ nativeLang: learningLangs.includes("ru") ? "en" : "ru", learningLangs }),
      getLanguageLevels: async () => learningLangs.map((languageCode) => ({ languageCode, proficiencyLevel: level })),
    },
    languageCache: { getAllLangs: () => Object.entries(LANG_ID).map(([code, id]) => ({ id, code })) },
  } as unknown as WordFeedDeps;
}

const card = (entryId: number, original: string, text: string, target = "ru") =>
  ({
    translationId: entryId * 10 + (LANG_ID[target] ?? 0),
    entryId,
    original,
    text,
    sourceLangId: LANG_ID.de,
    targetLangId: LANG_ID[target],
    inputType: "word",
  }) as SrsDueVocabularyCard;

function expectFair(game: FeedSession | null): void {
  for (const { options, right, answer, clue, lang } of game?.items ?? []) {
    expect(options).toHaveLength(3);
    expect(options[right]).toEqual({ text: answer, meaning: clue, lang });
    expect(new Set(options.map((o) => o.text.toLowerCase())).size).toBe(3);
    for (const [i, option] of options.entries())
      if (i !== right)
        expect(option.lang === lang && sameMeaning(option.meaning, clue), `${answer} / ${option.text}`).toBe(false);
  }
}

describe("startWordFeed", () => {
  it.each(["A1", "A2", "B1", "B2", "C1", "C2"])("deals a full, fair game at %s in every language", async (level) => {
    for (const lang of getSupportedLangs()) {
      const game = await startWordFeed(learner([lang], { level }), 7, NOW);
      expect(game?.items, lang).toHaveLength(FEED_ITEMS_PER_GAME);
      expect(game?.items.every((item) => item.starterId && !item.due)).toBe(true);
      expectFair(game);
    }
  });

  it("asks in every studied language, each word once, with the same word in another language as a trap", async () => {
    const game = await startWordFeed(learner(["de", "cs", "pl"]), 7, NOW);
    expectFair(game);
    expect(new Set(game?.items.map((item) => item.lang))).toEqual(new Set(["de", "cs", "pl"]));
    expect(new Set(game?.items.map((item) => item.starterId)).size).toBe(FEED_ITEMS_PER_GAME);
    const twins = game?.items.filter((item) =>
      item.options.some((o) => o.lang !== item.lang && o.meaning === item.clue),
    );
    expect(twins?.length).toBeGreaterThan(FEED_ITEMS_PER_GAME / 2);
  });

  it("puts own words before ready-made ones and marks only the due ones", async () => {
    const deps = learner(["de"], { due: [card(1, "Baum", "дерево")], ahead: [card(2, "Tisch", "стол")] });
    const game = await startWordFeed(deps, 7, NOW);
    expect(game?.items.slice(0, 3).map((item) => [item.entryId, item.due])).toEqual([
      [1, true],
      [2, false],
      [null, false],
    ]);
  });

  it("takes the trap for an own word from its saved translation into another studied language", async () => {
    const deps = learner(["de", "cs"], { due: [card(1, "Baum", "дерево"), card(1, "Baum", "strom", "cs")] });
    const own = (await startWordFeed(deps, 7, NOW))?.items.filter((item) => item.entryId === 1);
    expect(own).toHaveLength(1);
    expect(own?.[0]?.options.map((o) => o.text)).toEqual(expect.arrayContaining(["Baum", "strom"]));
  });

  it("never lays a synonym of the answer as a trap", async () => {
    const due = [card(1, "groß", "большой"), card(2, "riesig", "огромный, большой"), card(3, "klein", "маленький")];
    const game = await startWordFeed(learner(["de"], { due }), 7, NOW);
    expect(game?.items[0]?.options.map((o) => o.text)).not.toContain("riesig");
  });

  it("brings missed words first and played ones last", async () => {
    const due = [card(1, "Baum", "дерево"), card(2, "Tisch", "стол"), card(3, "Haus", "дом")];
    const deps = learner(["de"], { due });
    const game = await startWordFeed(deps, 7, NOW, { seen: [1, 3], again: [3] });
    expect(game?.items.slice(0, 3).map((item) => item.entryId)).toEqual([3, 2, 1]);

    const first = await startWordFeed(learner(["de"]), 7, NOW);
    const played = first?.items.flatMap((item) => item.starterId ?? []) ?? [];
    const next = await startWordFeed(learner(["de"]), 7, NOW, {
      seenStarters: played,
      againStarters: played.slice(4, 5),
    });
    expect(next?.items[0]?.starterId).toBe(played[4]);
    expect(next?.items.slice(1).some((item) => played.includes(item.starterId ?? ""))).toBe(false);
  });

  it("has no game for a learner with no language to play in", async () => {
    expect(await startWordFeed(learner([]), 7, NOW)).toBeNull();
  });
});
