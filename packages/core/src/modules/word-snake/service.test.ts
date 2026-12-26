/**
 * Spec — dealing a game to a learner with an empty dictionary:
 *
 * 1. Any level and any studied language gives a full game of ready-made words, clued in the native language.
 * 2. The same day deals the same words; words already played come after the ones not played yet.
 * 3. A chosen language is the only one in the game: its words, clues in the native language, tiles of its own words.
 *    `ALL_LANGUAGES` mixes every studied one, each word once and at its language's level; with one language it is that one.
 * 4. The game opens with short single words; sentences, saved or ready-made, never get in, however many come first.
 * 5. Every word says whether it is due: only a word from the due cards is, a ready-made one never.
 * 6. Words missed in another game are all in the next one, whatever was played since and however many words are saved; in
 *    a mixed game they do not wait their language's turn. Being asked again makes none of them due.
 */
import { describe, expect, it } from "vitest";
import type { SrsDueVocabularyCard } from "../../ports/vocabulary.repository.js";
import { getSupportedLangs } from "../i18n/i18n.js";
import { snakeTokens } from "./items.js";
import { SNAKE_ITEMS_PER_GAME } from "./pick.js";
import { startWordSnake, type WordSnakeDeps } from "./service.js";
import { ALL_LANGUAGES, createSnakeSession } from "./session.js";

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
    wordReviewRepository: { findPlayedWords: async () => [] },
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

it("never deals a ready-made sentence, in whatever language it is short", async () => {
  const seenStarters: string[] = [];
  for (let round = 0; round < 20; round++) {
    const game = await startWordSnake(newcomer("de", "A1"), 7, NOW, { seenStarters });
    seenStarters.push(...(game?.items.flatMap((item) => item.starterId ?? []) ?? []));
  }
  expect(seenStarters).toContain("at home");
  for (const sentence of ["good night", "I don't know"]) expect(seenStarters).not.toContain(sentence);
});

const LANG_ID = { ru: 1, en: 2, cs: 3 };

const card = (entryId: number, original: string, from: "en" | "cs", text: string, to: "ru" | "en" | "cs") =>
  ({
    entryId,
    original,
    text,
    sourceLangId: LANG_ID[from],
    targetLangId: LANG_ID[to],
    inputType: "word",
  }) as SrsDueVocabularyCard;

function learnerOf(learningLangs: string[], due: SrsDueVocabularyCard[]): WordSnakeDeps {
  return {
    vocabularyRepository: { findDueForSrs: async () => due, findAheadForSrs: async () => [] },
    userRepository: {
      getSettings: async () => ({ nativeLang: "ru", learningLangs }),
      getLanguageLevels: async () => [
        { languageCode: "en", proficiencyLevel: "C1" },
        { languageCode: "cs", proficiencyLevel: "A1" },
      ],
    },
    wordReviewRepository: { findPlayedWords: async () => [] },
    languageCache: { getAllLangs: () => Object.entries(LANG_ID).map(([code, id]) => ({ id, code })) },
  } as unknown as WordSnakeDeps;
}

describe("startWordSnake for a learner of several languages", () => {
  const due = [
    card(1, "weather", "en", "počasí", "cs"),
    card(1, "weather", "en", "погода", "ru"),
    card(2, "voda", "cs", "вода", "ru"),
    card(3, "bottle", "en", "láhev", "cs"),
  ];

  it.each([
    { language: "en", own: ["weather"] },
    { language: "cs", own: ["počasí", "voda"] },
  ])("plays $language alone when it is chosen", async ({ language, own }) => {
    const game = await startWordSnake(learnerOf(["en", "cs"], due), 7, NOW, { language });
    expect(game?.languageCode).toBe(language);
    expect(game?.items).toHaveLength(SNAKE_ITEMS_PER_GAME);
    expect(game?.items.every((item) => item.clueLang === "ru" && item.lang === undefined)).toBe(true);
    const saved = game?.items.filter((item) => item.entryId !== null).map((item) => item.answer);
    // "počasí" has six letters: it fits a beginner's board.
    expect(saved).toEqual(own);
  });

  it("finds the learner's own words behind a hundred saved sentences and opens with the short ones", async () => {
    const sentences = Array.from({ length: 100 }, (_, i) => card(100 + i, "I like green tea", "en", "чай", "ru"));
    const phrase = card(1, "break the ice", "en", "растопить лёд", "ru");
    const words = ["tree", "bottle", "friend"].map((word, i) => card(2 + i, word, "en", "x", "ru"));
    const saved = [...sentences, phrase, ...words];
    const deps = learnerOf(["en"], []);
    deps.vocabularyRepository.findDueForSrs = async (_user, _now, limit) => saved.slice(0, limit);
    const game = await startWordSnake(deps, 7, NOW);
    expect(game?.items.slice(0, 4).map((item) => item.answer)).toEqual(["tree", "bottle", "friend", "break the ice"]);
    expect(game?.items.slice(4).every((item) => item.starterId)).toBe(true);
  });

  it("mixes every studied language only when asked, each word once and at its own level", async () => {
    const game = await startWordSnake(learnerOf(["en", "cs"], due), 7, NOW, { language: ALL_LANGUAGES });
    expect(game?.languageCode).toBe(ALL_LANGUAGES);
    expect(game?.items).toHaveLength(SNAKE_ITEMS_PER_GAME);
    expect(new Set(game?.items.map((item) => `${item.lang} ${item.level}`))).toEqual(new Set(["en C1", "cs A1"]));
    expect(game?.items.filter((item) => item.entryId === 1)).toHaveLength(1);
    expect(game?.items.every((item) => item.clueLang === "ru")).toBe(true);
  });

  it.each(["en", ALL_LANGUAGES])("tells due words from the ones dealt ahead of time, playing %s", async (language) => {
    const deps = learnerOf(["en", "cs"], [card(1, "weather", "en", "погода", "ru")]);
    deps.vocabularyRepository.findAheadForSrs = async () => [card(2, "bottle", "en", "бутылка", "ru")];
    const game = await startWordSnake(deps, 7, NOW, { language });
    const due = (id: number) => game?.items.find((item) => item.entryId === id)?.due;
    expect([due(1), due(2)]).toEqual([true, false]);
    expect(game?.items.some((item) => item.starterId && item.due)).toBe(false);
  });

  it.each(["en", ALL_LANGUAGES])("deals every word missed in another game, playing %s", async (language) => {
    const words = ["bottle", "friend", "quiet", "money", "house", "bread", "chair", "river", "cloud", "plant", "smile"];
    const saved = words.map((word, i) => card(i + 1, word, "en", "x", "ru"));
    // Behind more saved words than a game usually looks through.
    const many = Array.from({ length: 300 }, (_, i) => card(100 + i, "table", "en", "x", "ru"));
    const deps = learnerOf(["en", "cs"], saved.slice(0, 1));
    deps.vocabularyRepository.findAheadForSrs = async (_user, _now, limit) =>
      [...many, ...saved.slice(1)].slice(0, limit);
    const again = [1, 7, 8, 9, 10, 11];
    // One of the C1 English set, one of the A1 Czech one.
    const againStarters = ["ruthless", "dog"];
    const game = await startWordSnake(deps, 7, NOW, { language, seen: [1, 7], again, againStarters });
    const dealt = game?.items ?? [];
    expect(dealt.flatMap((item) => (again.includes(item.entryId ?? 0) ? [item.entryId] : [])).sort()).toEqual(
      [...again].sort(),
    );
    expect(dealt.some((item) => againStarters.includes(item.starterId ?? ""))).toBe(true);
    expect(dealt.filter((item) => item.due).map((item) => item.entryId)).toEqual([1]);
  });

  it("plays the only studied language when a mix is asked for", async () => {
    const game = await startWordSnake(learnerOf(["cs"], due), 7, NOW, { language: ALL_LANGUAGES });
    expect(game?.languageCode).toBe("cs");
  });

  it("lays only tiles of the word's own language on a mixed board", () => {
    const english = { entryId: 1, answer: "bottle", clue: "бутылка", kind: "word", lang: "en" } as const;
    const czech = { entryId: 2, answer: "žízeň má", clue: "жажда", kind: "expression", lang: "cs" } as const;
    const game = createSnakeSession({ items: [english, czech], seed: "x", languageCode: ALL_LANGUAGES, level: "B1" });
    const allowed = [...snakeTokens(english).map((t) => t.value), "up out off in on down away over back around along"];
    const known = new Set(allowed.flatMap((value) => value.split(" ")));
    const foreign = new Set(snakeTokens(czech).map((t) => t.value));
    const laid = game.board?.cells.map((cell) => cell.value) ?? [];
    expect(laid.filter((value) => foreign.has(value) && !known.has(value))).toEqual([]);
  });
});
