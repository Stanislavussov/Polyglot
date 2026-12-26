/**
 * The words and the sound of "Crack the code", end to end: browser → /api/games/lock → core → dictionary or speech.
 *
 * Spec:
 * - A word of a lock is saved in the form a dictionary holds, with the learner's own language as its translation; saving it
 *   again finds the same entry, and the game then knows it. One request may ask about words of several languages.
 * - Its text comes from the game's books: an unknown id or a sentence's id saves nothing.
 * - A language the learner does not study, or their own one, is neither saved nor spoken.
 * - A sentence and a word are spoken from the books too. Without pronunciation in the plan the answer is "locked" and nothing is synthesised.
 */
import { languageRepository, vocabularyRepository } from "@polyglot/adapter-db";
import { describe, expect, it, vi } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const PHRASES = "/api/games/lock/phrases";
const KITCHEN = "de-home-2-0";
const audio = (id: string) => `/api/games/lock/audio?id=${id}`;

async function harnessWithSpeech(features: string[]) {
  const generateSpeech = vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]) });
  const harness = await createWebHarness((base) => ({
    ai: { ...base.ai, generateSpeech },
    settings: Object.assign(Object.create(base.settings), {
      getTtsConfig: async () => ({ enabled: true, modelId: "test-tts", voice: "alloy", maxChars: 200 }),
    }),
    featureAccess: { ...base.featureAccess, listFeatures: async () => new Set(features) },
  }));
  return { harness, generateSpeech };
}

describe("the words of a lock in the dictionary (integration)", () => {
  // @business Every word the app shows in a studied language can be kept right there.
  it("saves a word once, in its dictionary form, and knows it afterwards", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de", "cs"] });
    const browser = harness.as(userId);

    const response = await browser.post(PHRASES, { id: KITCHEN });
    expect(response.status).toBe(200);
    const { entryId } = response.body as { entryId: number };
    const kept = await vocabularyRepository.findById(entryId);
    expect(kept).toMatchObject({
      userId,
      original: "die Küche",
      inputType: "word",
      sourceLangId: (await languageRepository.findByCode("de"))?.id,
      nativeMeaning: "кухня",
    });

    expect((await browser.post(PHRASES, { id: KITCHEN })).body).toEqual({ entryId });
    expect((await browser.post(PHRASES, { id: "cs-home-2-0" })).status).toBe(200);
    const asked = { ids: [KITCHEN, "de-home-2-1", "cs-home-2-0", "cs-home-2-1", "xx"] };
    expect((await browser.post(`${PHRASES}/saved`, asked)).body).toEqual({ ids: [KITCHEN, "cs-home-2-0"] });
  });

  it("saves nothing for an unknown id, a sentence, a language not studied, one's own language or a visitor", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { nativeLang: "ru", learningLangs: ["de", "ru"] });
    const browser = harness.as(userId);
    for (const id of ["de-home-2-9", "de-home-0", "sk-home-2-0", "fr-home-2-0", "ru-home-2-0", "der Tisch"])
      expect((await browser.post(PHRASES, { id })).status, id).toBe(404);
    expect(await vocabularyRepository.findByUser(userId)).toEqual([]);
    expect((await harness.anonymous().post(PHRASES, { id: KITCHEN })).status).toBe(401);
  });
});

describe("the sound of a lock (integration)", () => {
  it("speaks a sentence and a word of a studied language, and nothing else", async () => {
    const { harness, generateSpeech } = await harnessWithSpeech(["pronunciation"]);
    const browser = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de"] }));
    for (const [id, text] of [
      ["de-home-0", "Es war eine Frau oder ein Mädchen."],
      // The first of the sentences that rule out a word of the lock.
      ["de-home-24", "Es war nicht die Großmutter."],
      [KITCHEN, "die Küche"],
      ["de-cat-9", "Die Katze frisst es nicht, sie trinkt es."],
    ] as const) {
      const response = await browser.get(audio(id));
      expect(response.headers["content-type"]).toBe("audio/mpeg");
      expect(generateSpeech).toHaveBeenLastCalledWith(expect.objectContaining({ text }));
    }
    for (const id of ["de-home-36", "fr-home-0", "Guten%20Tag"])
      expect((await browser.get(audio(id))).status, id).toBe(404);
    expect(generateSpeech).toHaveBeenCalledTimes(4);
  });

  it("stays locked without pronunciation in the plan", async () => {
    const { harness, generateSpeech } = await harnessWithSpeech([]);
    const browser = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de"] }));
    expect(await browser.get(audio("de-home-0"))).toMatchObject({ status: 403, body: { code: "locked" } });
    expect(generateSpeech).not.toHaveBeenCalled();
  });
});
