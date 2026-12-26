/**
 * Saving a phrase after "Run by the phrase", "Word slope" or "Radio intercept", end to end: browser → /api/games → core → dictionary.
 *
 * Spec:
 * - A phrase of either game is saved once, with its meaning in the learner's own language; saving again finds the same entry.
 * - Its text comes from the game's set: an unknown id, or an id of the other game, saves nothing.
 * - The game learns which of its phrases the dictionary already has, however they got there; other people's do not count.
 * - A single word heard on the radio is saved once as a card; a word that is not in the phrase is refused.
 * - The radio is closed to a learner until it is opened in the admin panel.
 * - Only a learner of English can save one; no session, no answer.
 */
import {
  languageRepository,
  userRepository,
  vocabularyDictionaryRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import { describe, expect, it } from "vitest";
import { deterministicTranslateAi } from "../../../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const CASES = [
  {
    game: "run",
    id: "b1-11",
    other: "b1-12",
    foreign: "p-turn-on",
    entry: { original: "I'm waiting for the bus.", inputType: "sentence", meaning: "Я жду автобус" },
  },
  {
    game: "radio",
    id: "a2-sentence-1",
    other: "b1-12",
    foreign: "p-turn-on",
    entry: { original: "The soup is too hot.", inputType: "sentence", meaning: "Суп слишком горячий" },
  },
  {
    game: "slope",
    id: "p-turn-on",
    other: "p-wake-up",
    foreign: "b1-11",
    entry: { original: "turn on the light", inputType: "phrase", meaning: "включить свет" },
  },
] as const;

/** Opens what is still being tried out as well. */
async function arrangeTester(): Promise<number> {
  const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] });
  await userRepository.updateAudienceGroup(userId, "tester");
  return userId;
}

describe("phrases of the games in the dictionary (integration)", () => {
  // @business A phrase missed in a game can be kept at once, and learnt later like any other word.
  it.each(CASES)("saves a phrase of the $game once and knows it afterwards", async (played) => {
    const { game, id, other, foreign, entry } = played;
    const harness = await createWebHarness();
    const userId = await arrangeTester();
    const browser = harness.as(userId);
    const saved = async () => (await browser.post(`/api/games/${game}/phrases/saved`, { ids: [id, other] })).body;
    expect(await saved()).toEqual({ ids: [] });

    const response = await browser.post(`/api/games/${game}/phrases`, { id });
    expect(response.status).toBe(200);
    const { entryId } = response.body as { entryId: number };
    const english = await languageRepository.findByCode("en");
    const kept = await vocabularyRepository.findById(entryId);
    expect(kept).toMatchObject({
      userId,
      original: entry.original,
      inputType: entry.inputType,
      sourceLangId: english?.id,
      nativeMeaning: entry.meaning,
    });
    expect(kept?.translations.map(({ text }) => text)).toContain(entry.meaning);
    const dictionaries = await vocabularyDictionaryRepository.listByUser(userId);
    expect(dictionaries.map(({ entryCount }) => entryCount)).toEqual([1]);

    expect((await browser.post(`/api/games/${game}/phrases`, { id })).body).toEqual({ entryId });
    expect(await saved()).toEqual({ ids: [id] });

    expect((await browser.post(`/api/games/${game}/phrases`, { id: foreign })).status).toBe(404);
    const stranger = harness.as(await arrangeTester());
    expect((await stranger.post(`/api/games/${game}/phrases/saved`, { ids: [id] })).body).toEqual({ ids: [] });
  });

  // @business Any word heard in the game can be kept right there.
  it("saves a word heard on the radio once, as a card, and no word that was not said", async () => {
    const harness = await createWebHarness((base) => ({ ai: { ...base.ai, ...deterministicTranslateAi() } }));
    const userId = await arrangeTester();
    const browser = harness.as(userId);
    const words = "/api/games/radio/words";
    const first = await browser.post(words, { id: "a2-sentence-1", word: "soup" });
    expect(first.status).toBe(200);
    expect((await browser.post(words, { id: "a2-sentence-1", word: "soup" })).body).toEqual(first.body);
    const { entryId } = first.body as { entryId: number };
    expect(await vocabularyRepository.findById(entryId)).toMatchObject({ userId, original: "soup" });
    expect((await browser.post(words, { id: "a2-sentence-1", word: "soap" })).status).toBe(404);
    expect((await browser.post(words, { id: "nope", word: "soup" })).status).toBe(404);
    expect((await browser.post(words, {})).status).toBe(404);
  });

  // @business The radio is a game for every learner of English, on the free plan too.
  it("is open to a learner who is no tester and pays nothing", async () => {
    const harness = await createWebHarness((base) => ({ ai: { ...base.ai, ...deterministicTranslateAi() } }));
    const learner = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] }));
    expect((await learner.post("/api/games/radio/words", { id: "a2-sentence-1", word: "soup" })).status).toBe(200);
    expect((await learner.post("/api/games/radio/phrases", { id: "a2-sentence-1" })).status).toBe(200);
  });

  it("saves nothing for someone who does not learn English, a broken request or a visitor", async () => {
    const harness = await createWebHarness();
    const german = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de"] }));
    expect((await german.post("/api/games/slope/phrases", { id: "p-turn-on" })).status).toBe(404);
    expect((await german.post("/api/games/slope/phrases", {})).status).toBe(404);
    expect((await german.post("/api/games/slope/phrases/saved", { ids: "all" })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/run/phrases", { id: "b1-11" })).status).toBe(401);
  });
});
