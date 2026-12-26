/**
 * Spec — "Explain it to the monster":
 *
 * 1. A game is five words in one studied language, own ones first; a learner with no words gets ready-made ones that can
 *    be described, at any level and in any language. Every language has an opener.
 * 2. The one who guesses is never told the word; the one who reviews is.
 * 3. A word is passed when one of the guesses is the word, or another name for exactly the same thing, or when the
 *    judge, who knows the word, finds that the description fits it and is enough.
 * 4. After a miss the learner sees the wrong guesses; after a hit only the right one. The definition and a sentence with the word come with both.
 *    So does the check of the language: at most two mistakes with their reasons. A changed capital letter or comma is no mistake.
 * 5. Saying the word itself costs nothing: no AI call, no attempt.
 * 6. The daily allowance comes from settings per plan and is checked before the AI is called; no plan and no role passes
 *    the safety cap. An answered description is recorded with zero credits, a failed one not at all.
 * 7. Only a word of one's own, or a ready-made one, in a studied language can be described.
 * 8. A word says whether "Feed the monster" could deal it: only such a one can be offered there after a miss.
 */
import { describe, expect, it, vi } from "vitest";
import { getSupportedLangs } from "../i18n/i18n.js";
import { seededRandom } from "../word-snake/board.js";
import type { WordSnakeDeps } from "../word-snake/service.js";
import { DEFAULT_WORD_EXPLAIN_CONFIG, WORD_EXPLAIN_DAILY_CEILING } from "./config.js";
import { EXPLAIN_ITEMS_PER_GAME, startWordExplain } from "./deal.js";
import { explainWord, type WordExplainDeps, wordExplainLimit } from "./service.js";

const NOW = new Date("2026-12-24T10:00:00Z");
const LANGS = [
  { id: 1, code: "ru" },
  { id: 2, code: "en" },
];
const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };
const entry = {
  id: 5,
  userId: 7,
  original: "interview",
  sourceLangId: 2,
  nativeMeaning: null,
  translations: [{ targetLangId: 1, text: "собеседование" }],
};

const SWAP = { said: "talk to get work", better: "conversation about a job", meaning: "разговор о работе" };
const HELPER = { text: "employer", meaning: "работодатель" };
const REVIEW = {
  inAskedLanguage: true,
  describesWord: false,
  alsoCounts: ["job interview"],
  betterWords: [] as (typeof SWAP)[],
  helpfulWords: [HELPER],
  dictionaryDefinition: "a formal meeting where somebody asks you questions",
  wordInUse: "She has an interview at the bank tomorrow.",
};

function setup({
  guesses = ["meeting", "exam"],
  review = {},
  used = 0,
}: {
  guesses?: string[];
  review?: Partial<typeof REVIEW>;
  used?: number;
} = {}) {
  const prompts: string[] = [];
  const generateObject = vi.fn(async (prompt: string, schema: { safeParse: (v: unknown) => { success: boolean } }) => {
    prompts.push(prompt);
    const guess = { monsterGuesses: guesses };
    return schema.safeParse(guess).success ? guess : { ...REVIEW, ...review };
  });
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getWordExplainConfig: async () => DEFAULT_WORD_EXPLAIN_CONFIG },
    translationRequests: { countRequestsInWindow: async () => used, logTranslationRequest },
    users: {
      getSettings: async () => ({ nativeLang: "ru", interfaceLang: "ru", learningLangs: ["en"] }),
      getLanguageLevels: async () => [{ languageCode: "en", proficiencyLevel: "A2" }],
    },
    vocabulary: {
      findById: async (id: number) => (id === entry.id ? entry : id === 6 ? { ...entry, userId: 8 } : null),
    },
    languageCache: { getAllLangs: () => LANGS },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as WordExplainDeps;
  const describeIt = (description: string, over: Partial<Parameters<typeof explainWord>[0]> = {}) =>
    explainWord({ user, word: { entryId: 5 }, language: "en", description, ...over }, deps);
  return { describeIt, generateObject, logTranslationRequest, prompts };
}

describe("startWordExplain", () => {
  const learner = (lang: string, level: string) =>
    ({
      vocabularyRepository: { findDueForSrs: async () => [], findAheadForSrs: async () => [] },
      userRepository: {
        getSettings: async () => ({ nativeLang: lang === "ru" ? "en" : "ru", learningLangs: [lang] }),
        getLanguageLevels: async () => [{ languageCode: lang, proficiencyLevel: level }],
      },
      wordReviewRepository: { findPlayedWords: async () => [] },
      languageCache: { getAllLangs: () => LANGS },
    }) as unknown as WordSnakeDeps;

  it.each(["A1", "B1", "C2"])("deals a full game at %s in every language", async (level) => {
    for (const lang of getSupportedLangs()) {
      const game = await startWordExplain(learner(lang, level), 7, NOW);
      expect(game?.items, lang).toHaveLength(EXPLAIN_ITEMS_PER_GAME);
      expect(game?.opener, lang).toBeTruthy();
    }
  });

  it("shows the meaning in the learner's own language, also when the word was saved from another studied one", async () => {
    const deps = learner("en", "A1");
    const card = {
      entryId: 5,
      original: "der Baum",
      text: "tree",
      sourceLangId: 3,
      targetLangId: 2,
      nativeMeaning: "дерево",
    };
    Object.assign(deps.vocabularyRepository, { findDueForSrs: async () => [card] });
    const game = await startWordExplain(deps, 7, NOW);
    expect(game?.items[0]).toMatchObject({ entryId: 5, answer: "tree", clue: "дерево", clueLang: "ru" });
  });

  it("opens with another due word each time, and never with one just missed", async () => {
    const deps = learner("en", "A1");
    const texts = ["tree", "river", "house", "garden", "bridge", "window", "candle", "mirror"];
    const due = texts.map((original, i) => ({
      entryId: i + 1,
      original,
      text: "слово",
      sourceLangId: 2,
      targetLangId: 1,
    }));
    const missed = [{ entryId: 1, starterId: null, lang: "en" }];
    Object.assign(deps.vocabularyRepository, { findDueForSrs: async () => due });
    Object.assign(deps.wordReviewRepository, { findPlayedWords: async () => missed });
    const openings = new Set<string | undefined>();
    for (const roll of [0, 0.3, 0.6, 0.99]) {
      const game = await startWordExplain(deps, 7, NOW, {}, () => roll);
      expect(game?.items.map((item) => item.answer)).not.toContain("tree");
      openings.add(game?.items[0]?.answer);
    }
    expect(openings.size).toBeGreaterThan(1);
  });

  it("lets up to two guests into a full dictionary: a ready-made word and one described long ago", async () => {
    const deps = learner("en", "A1");
    const letters = [..."abcdefghijklmnopqrstuvwxyz"];
    const card = (entryId: number) => ({
      entryId,
      original: `${letters[Math.floor(entryId / 26)]}${letters[entryId % 26]}word`,
      text: "слово",
      sourceLangId: 2,
      targetLangId: 1,
    });
    const cards = (from: number, count: number) => Array.from({ length: count }, (_, i) => card(from + i));
    // Described: 1–5 long ago, 6–30 in the last five games. Never described: 100–139.
    const described = cards(1, 30).map(({ entryId }) => ({ entryId, starterId: null, lang: "en" }));
    Object.assign(deps.vocabularyRepository, {
      findDueForSrs: async () => cards(100, 40),
      findAheadForSrs: async () => cards(1, 30),
    });
    Object.assign(deps.wordReviewRepository, { findPlayedWords: async () => described });
    const random = seededRandom("guests");
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const items = (await startWordExplain(deps, 7, NOW, {}, random))?.items ?? [];
      const ready = items.filter((item) => item.starterId).length;
      const old = items.filter((item) => item.entryId !== null && item.entryId <= 5).length;
      expect(items).toHaveLength(EXPLAIN_ITEMS_PER_GAME);
      expect(new Set(items.map((item) => item.answer)).size).toBe(EXPLAIN_ITEMS_PER_GAME);
      expect(items[0]?.entryId).toBeGreaterThanOrEqual(100);
      expect(items.some(({ entryId }) => entryId !== null && entryId > 5 && entryId < 100)).toBe(false);
      seen.add(`${ready} ready, ${old} old`);
    }
    expect([...seen].sort()).toEqual(["0 ready, 0 old", "0 ready, 1 old", "1 ready, 0 old", "1 ready, 1 old"]);
  });

  it("knows which of its words the monster could be fed", async () => {
    const deps = learner("en", "B1");
    const card = (entryId: number, original: string, text: string) => ({
      entryId,
      original,
      text,
      sourceLangId: 2,
      targetLangId: 1,
      inputType: "word",
    });
    const explained = "собрание людей, которые обсуждают важный для всех вопрос";
    const due = [
      card(1, "bottle", "бутылка"),
      card(2, "congratulations", "поздравления"),
      card(3, "meeting", explained),
    ];
    Object.assign(deps.vocabularyRepository, { findDueForSrs: async () => due });
    Object.assign(deps.languageCache, { getAllLangs: () => LANGS });
    const game = await startWordExplain(deps, 7, NOW, {}, () => 0);
    const elsewhere = Object.fromEntries(game?.items.map((item) => [item.entryId ?? "new", item.elsewhere]) ?? []);
    expect(elsewhere).toEqual({ 1: true, 2: false, 3: false, new: true });
  });

  it("brings words not played yet first", async () => {
    const first = await startWordExplain(learner("en", "A1"), 7, NOW);
    const seenStarters = first?.items.map((item) => item.starterId as string) ?? [];
    const next = await startWordExplain(learner("en", "A1"), 7, NOW, { seenStarters });
    expect(next?.items.some((item) => seenStarters.includes(item.starterId as string))).toBe(false);
  });
});

describe("explainWord", () => {
  it("lets the monster guess without telling it the word", async () => {
    const { describeIt, prompts, logTranslationRequest } = setup({ guesses: ["exam", "Interview"] });
    expect(await describeIt("a formal meeting to get a job")).toEqual({
      status: "guessed",
      guesses: ["Interview"],
      swaps: [],
      helpers: [HELPER],
      definition: REVIEW.dictionaryDefinition,
      example: REVIEW.wordInUse,
    });
    const [guess, review] = prompts as [string, string];
    expect(guess).not.toMatch(/interview|собеседование/i);
    expect(review).toContain("собеседование");
    expect(logTranslationRequest).toHaveBeenCalledWith(7, "[wordExplain]", "en", [], 0);
  });

  it("accepts another name for the same thing", async () => {
    expect(await setup({ guesses: ["a job interview"] }).describeIt("a meeting")).toMatchObject({ status: "guessed" });
  });

  it("answers a miss with its guesses and the words that would help", async () => {
    const { describeIt } = setup({ review: { betterWords: [SWAP] } });
    expect(await describeIt("A talk to get work.")).toEqual({
      status: "missed",
      guesses: ["meeting", "exam"],
      swaps: [SWAP],
      helpers: [HELPER],
      definition: REVIEW.dictionaryDefinition,
      example: REVIEW.wordInUse,
    });
  });

  it("passes a description the judge finds good enough, whatever the monster guessed", async () => {
    const { describeIt } = setup({ review: { describesWord: true } });
    expect(await describeIt("a talk to get work")).toMatchObject({ status: "guessed", guesses: ["interview"] });
  });

  it.each([
    ["a full stop the recogniser put in the middle", { said: "room. is evident", better: "room, it is evident" }],
    ["an ending", { said: "peoples", better: "people" }],
    ["a small word", { said: "is evident", better: "it is evident" }],
    ["the played word itself", { said: "a talk", better: "an interview" }],
    ["a word the learner has already said", { said: "a talk", better: "the room" }],
    ["words nobody said", { said: "a chat", better: "a discussion" }],
  ])("never offers %s as a better word", async (_name, swap) => {
    const { describeIt } = setup({ review: { betterWords: [{ ...swap, meaning: "слово" }] } });
    expect(await describeIt("a talk for peoples in the room. is evident")).toMatchObject({ swaps: [] });
  });

  it("offers at most one better word and two helpers, never the played word or one twice", async () => {
    const words = [
      "conversation about a job",
      "employer",
      "Employer",
      "an interview",
      " ",
      "job",
      "to hire",
      "candidate",
      "question",
    ];
    const { describeIt } = setup({
      review: { betterWords: [SWAP, SWAP, SWAP], helpfulWords: words.map((text) => ({ text, meaning: "слово" })) },
    });
    const answer = await describeIt("a talk to get work");
    expect(answer).toMatchObject({ swaps: [SWAP] });
    expect("helpers" in answer && answer.helpers.map(({ text }) => text)).toEqual(["Employer", "job"]);
  });

  it("says when the description is in another language", async () => {
    const { describeIt } = setup({ review: { inAskedLanguage: false } });
    expect(await describeIt("встреча с вопросами")).toEqual({ status: "other_language" });
  });

  it("asks nobody when the word itself is said", async () => {
    const { describeIt, generateObject, logTranslationRequest } = setup();
    expect(await describeIt("An interview is a meeting")).toEqual({ status: "named", said: "interview" });
    expect(generateObject).not.toHaveBeenCalled();
    expect(logTranslationRequest).not.toHaveBeenCalled();
  });

  it("stops at the plan's daily allowance before the AI is called", async () => {
    const { describeIt, generateObject } = setup({ used: DEFAULT_WORD_EXPLAIN_CONFIG.dailyByPlan.free as number });
    expect(await describeIt("a meeting")).toMatchObject({ status: "limit", resetAt: expect.any(Date) });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("spends nothing on a failed answer", async () => {
    const { describeIt, generateObject, logTranslationRequest } = setup();
    generateObject.mockRejectedValue(new Error("down"));
    await expect(describeIt("a meeting")).rejects.toThrow("down");
    expect(logTranslationRequest).not.toHaveBeenCalled();
  });

  it.each([
    ["another learner's word", { word: { entryId: 6 } }],
    ["a deleted word", { word: { entryId: 99 } }],
    ["an unknown ready-made word", { word: { starterId: "no such word" } }],
    ["a language not studied", { language: "de" }],
  ])("refuses %s", async (_name, over) => {
    expect(await setup().describeIt("a meeting", over)).toEqual({ status: "not_found" });
  });
});

describe("wordExplainLimit", () => {
  it("follows the plan and never passes the cap", () => {
    const limit = (
      over: object,
      dailyByPlan: Record<string, number | null> = DEFAULT_WORD_EXPLAIN_CONFIG.dailyByPlan,
    ) => wordExplainLimit({ ...user, ...over }, { dailyByPlan });
    expect(limit({})).toBe(DEFAULT_WORD_EXPLAIN_CONFIG.dailyByPlan.free);
    expect(limit({ audienceGroup: "admin" })).toBe(WORD_EXPLAIN_DAILY_CEILING);
    expect(limit({}, { free: null })).toBe(WORD_EXPLAIN_DAILY_CEILING);
    expect(limit({}, { free: 9999 })).toBe(WORD_EXPLAIN_DAILY_CEILING);
    expect(limit({}, {})).toBe(0);
  });
});
