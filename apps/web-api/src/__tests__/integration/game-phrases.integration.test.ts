/**
 * Saving a phrase after "Run by the phrase", "Word slope" or a meme, end to end: browser → /api/games → core → dictionary.
 *
 * Spec:
 * - A phrase of any of them is saved once, with its meaning in the learner's own language; saving again finds the same entry.
 * - Its text comes from the game's set: an unknown id, or an id of another game, saves nothing.
 * - The game learns which of its phrases the dictionary already has, however they got there; other people's do not count.
 * - The memes are for testers and admins until the admin panel opens them: nobody else saves or hears one.
 * - Only a learner of English can save one; no session, no answer.
 */
import {
  languageRepository,
  userRepository,
  vocabularyDictionaryRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import { describe, expect, it, vi } from "vitest";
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
    game: "slope",
    id: "p-turn-on",
    other: "p-wake-up",
    foreign: "b1-11",
    entry: { original: "turn on the light", inputType: "phrase", meaning: "включить свет" },
  },
  {
    game: "memes",
    id: "touch-grass",
    other: "fomo",
    foreign: "b1-11",
    entry: { original: "touch grass", inputType: "phrase", meaning: "выйти на воздух и отдохнуть от интернета" },
  },
] as const;

describe("phrases of the games in the dictionary (integration)", () => {
  // @business A phrase missed in a game can be kept at once, and learnt later like any other word.
  it.each(CASES)("saves a phrase of the $game once and knows it afterwards", async (played) => {
    const { game, id, other, foreign, entry } = played;
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] });
    if (game === "memes") await userRepository.updateAudienceGroup(userId, "tester");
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
    const strangerId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] });
    if (game === "memes") await userRepository.updateAudienceGroup(strangerId, "tester");
    const stranger = harness.as(strangerId);
    expect((await stranger.post(`/api/games/${game}/phrases/saved`, { ids: [id] })).body).toEqual({ ids: [] });
  });

  it("saves nothing for someone who does not learn English, a broken request or a visitor", async () => {
    const harness = await createWebHarness();
    const german = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de"] }));
    expect((await german.post("/api/games/slope/phrases", { id: "p-turn-on" })).status).toBe(404);
    expect((await german.post("/api/games/slope/phrases", {})).status).toBe(404);
    expect((await german.post("/api/games/slope/phrases/saved", { ids: "all" })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/run/phrases", { id: "b1-11" })).status).toBe(401);
  });

  // @business Memes are tried out by testers first; everyone else gets neither the page's words nor its voice.
  it("keeps the memes from a learner until they are opened", async () => {
    const harness = await createWebHarness();
    const learner = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] }));
    expect(await learner.post("/api/games/memes/phrases", { id: "fomo" })).toMatchObject({ status: 403 });
    expect((await learner.get("/api/me")).body).toMatchObject({ access: { memes: "off" } });
  });

  it("speaks a phrase of the memes by its id and nothing else", async () => {
    const generateSpeech = vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]) });
    const harness = await createWebHarness((base) => ({ ai: { ...base.ai, generateSpeech } }));
    const testerId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] });
    await userRepository.updateAudienceGroup(testerId, "tester");
    const tester = harness.as(testerId);
    expect((await tester.get("/api/games/memes/audio?id=b1-11")).status).toBe(404);
    expect((await tester.get("/api/games/memes/audio")).status).toBe(404);
    expect(generateSpeech).not.toHaveBeenCalled();
    expect((await tester.get("/api/games/memes/audio?id=spill-the-tea")).status).toBe(200);
    expect(generateSpeech.mock.calls.map(([{ text }]) => text)).toEqual(["spill the tea"]);
  });
});
