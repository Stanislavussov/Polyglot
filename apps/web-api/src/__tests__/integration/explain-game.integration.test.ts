/**
 * "Explain it to the monster", end to end: browser → /api/games/explain → AI double → SRS rows and the day's allowance.
 *
 * Spec:
 * - The game is dealt from the learner's own words first, then ready-made ones.
 * - A guessed word of one's own moves its review schedule; a missed one does not. A guess after help moves it less.
 * - Every judged description comes back with words that help, guessed or not.
 * - A description the judge finds good enough passes and is graded like a guess.
 * - A described word, guessed or not, does not come again until the new ones run out.
 * - A missed word stays due, yet the next game does not open with it.
 * - Saying the word itself, and a failed AI answer, spend nothing; every other description counts towards the day,
 *   and none touches the normal translations.
 * - A word the monster suggested is saved as a full card, once, as one normal translation.
 * - Nobody can describe another learner's word; no session, no game.
 */
import { languageRepository, translationRequestRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { AIPort, ExplainGame } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { deterministicTranslateAi } from "../../../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const PATH = "/api/games/explain/descriptions";

const SWAP = { said: "ist groß", better: "ist riesig", meaning: "very big" };
const HELPER = { text: "der Wald", meaning: "forest" };

async function setUp({ perDay = 10 } = {}) {
  const monster = { guesses: ["der Stuhl"], accepts: false, down: false };
  const cards = deterministicTranslateAi();
  const generateObject: AIPort["generateObject"] = async (prompt, schema, model, options) => {
    if (monster.down) throw new Error("provider down");
    const guess = schema.safeParse({ monsterGuesses: monster.guesses });
    if (guess.success) return guess.data;
    const review = schema.safeParse({
      inAskedLanguage: true,
      describesWord: monster.accepts,
      alsoCounts: [],
      betterWords: [SWAP],
      helpfulWords: [HELPER],
      dictionaryDefinition: "eine große Pflanze",
      wordInUse: "Der Baum steht im Garten.",
    });
    return review.success ? review.data : cards.generateObject!(prompt, schema, model, options);
  };
  const harness = await createWebHarness((base) => ({
    ai: { ...base.ai, ...cards, generateObject },
    settings: Object.assign(Object.create(base.settings), {
      getWordExplainConfig: async () => ({ modelId: "test/model", dailyByPlan: { free: perDay } }),
    }),
  }));
  const userId = await arrangeWebLearner(uniqueTelegramId());
  return { harness, monster, userId, browser: harness.as(userId) };
}

async function seedDueWord(userId: number, original: string, text: string): Promise<number> {
  const [de, ru] = await Promise.all(["de", "ru"].map((code) => languageRepository.findByCode(code)));
  if (!de || !ru) throw new Error("Expected seeded languages");
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: de.id,
    inputType: "word",
    translations: [{ targetLangId: ru.id, text, details: { synonyms: [], examples: [] } }],
  });
  for (const translation of entry.translations) {
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(Date.now() - DAY_MS),
      reviewCount: 2,
    });
  }
  return entry.id;
}

async function dueInDays(userId: number, entryId: number): Promise<number> {
  const card = await vocabularyRepository.findEntrySrsCard(userId, entryId);
  return Math.round(((card?.srsDueDate?.getTime() ?? 0) - Date.now()) / DAY_MS);
}

const about = (entryId: number, description: string, helped = false) => ({
  word: { entryId },
  language: "de",
  description,
  helped,
});

describe("explain it to the monster (integration)", () => {
  // @business Describing a word in the language you learn counts as reviewing it, once the monster understood you.
  it("deals the learner's words and reschedules the one the monster guessed", async () => {
    const { browser, monster, userId } = await setUp();
    const tree = await seedDueWord(userId, "der Baum", "дерево");
    const { game } = (await browser.post("/api/games/explain")).body as { game: ExplainGame };
    expect(game).toMatchObject({ languageCode: "de", items: { length: 5 } });
    expect(game.items[0]).toEqual({
      entryId: tree,
      answer: "der Baum",
      clue: "дерево",
      clueLang: "ru",
      kind: "expression",
      elsewhere: true,
    });

    const missed = await browser.post(PATH, about(tree, "Es ist groß."));
    expect(missed.body).toMatchObject({
      status: "missed",
      guesses: ["der Stuhl"],
      swaps: [SWAP],
      helpers: [HELPER],
    });
    expect(await dueInDays(userId, tree)).toBe(-1);
    const next = (await browser.post("/api/games/explain")).body as { game: ExplainGame };
    expect(next.game.items.map((item) => item.entryId)).not.toContain(tree);

    monster.guesses = ["Baum"];
    const guessed = await browser.post(PATH, about(tree, "Es wächst im Wald."));
    expect(guessed.body).toMatchObject({
      status: "guessed",
      guesses: ["Baum"],
      definition: "eine große Pflanze",
      example: "Der Baum steht im Garten.",
    });
    expect(await dueInDays(userId, tree)).toBeGreaterThan(6);
  });

  it("reschedules a word whose description only the judge accepted", async () => {
    const { browser, monster, userId } = await setUp();
    const tree = await seedDueWord(userId, "der Baum", "дерево");
    monster.accepts = true;
    const passed = await browser.post(PATH, about(tree, "Es wächst im Wald."));
    expect(passed.body).toMatchObject({ status: "guessed", guesses: ["der Baum"] });
    expect(await dueInDays(userId, tree)).toBeGreaterThan(6);
  });

  it("moves a word guessed after help less far than one guessed at once", async () => {
    const { browser, monster, userId } = await setUp();
    const [alone, helped] = [await seedDueWord(userId, "Baum", "дерево"), await seedDueWord(userId, "Tisch", "стол")];
    monster.guesses = ["Baum", "Tisch"];
    await browser.post(PATH, about(alone, "Es wächst im Wald."));
    await browser.post(PATH, about(helped, "Man isst daran.", true));
    expect(await dueInDays(userId, helped)).toBeLessThan(await dueInDays(userId, alone));
  });

  it("lets a learner with no words describe a ready-made one", async () => {
    const { browser, monster } = await setUp();
    const { game } = (await browser.post("/api/games/explain")).body as { game: ExplainGame };
    const word = game.items[0]!;
    monster.guesses = [word.answer];
    const answer = await browser.post(PATH, {
      word: { starterId: word.starterId },
      language: "de",
      description: "xyz",
    });
    expect(answer.body).toMatchObject({ status: "guessed" });

    monster.guesses = ["der Stuhl"];
    const second = { word: { starterId: game.items[1]?.starterId }, language: "de", description: "xyz" };
    expect((await browser.post(PATH, second)).body).toMatchObject({ status: "missed" });
    const next = (await browser.post("/api/games/explain")).body as { game: ExplainGame };
    const met = game.items.slice(0, 2).map((item) => item.starterId);
    expect(next.game.items.filter((item) => met.includes(item.starterId))).toEqual([]);
  });

  it("counts only answered descriptions towards the day, and no translations", async () => {
    const { browser, monster, userId } = await setUp({ perDay: 1 });
    const tree = await seedDueWord(userId, "der Baum", "дерево");
    expect((await browser.post(PATH, about(tree, "Ein Baum im Wald"))).body).toEqual({ status: "named", said: "Baum" });
    monster.down = true;
    expect((await browser.post(PATH, about(tree, "Es ist groß."))).status).toBe(502);
    monster.down = false;
    expect((await browser.post(PATH, about(tree, "Es ist groß."))).status).toBe(200);
    expect(await browser.post(PATH, about(tree, "Es ist grün."))).toMatchObject({
      status: 429,
      body: { code: "limit", reason: "word_explain", resetAt: expect.any(String) },
    });
    expect(await translationRequestRepository.getUserCreditsInWindow(userId, new Date(0))).toBe(0);
  });

  it("saves a word the monster suggested once, as one translation", async () => {
    const { browser, harness, userId } = await setUp();
    const word = { text: HELPER.text, language: "de" };
    const saved = await browser.post("/api/games/explain/words", word);
    expect(saved).toMatchObject({ status: 200, body: { entryId: expect.any(Number) } });
    expect((await browser.post("/api/games/explain/words", word)).body).toEqual(saved.body);
    expect(await translationRequestRepository.getUserCreditsInWindow(userId, new Date(0))).toBe(1);
    expect((await browser.post("/api/games/explain/words", { ...word, text: " " })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/explain/words", word)).status).toBe(401);
  });

  it("refuses another learner's word, an empty description and a visitor with no session", async () => {
    const { browser, harness, userId } = await setUp();
    const tree = await seedDueWord(userId, "der Baum", "дерево");
    const stranger = harness.as(await arrangeWebLearner(uniqueTelegramId()));
    expect((await stranger.post(PATH, about(tree, "Es ist groß."))).status).toBe(404);
    expect((await browser.post(PATH, about(tree, "  "))).status).toBe(400);
    expect((await harness.anonymous().post(PATH, about(tree, "Es ist groß."))).status).toBe(401);
    expect((await harness.anonymous().post("/api/games/explain")).status).toBe(401);
  });
});
