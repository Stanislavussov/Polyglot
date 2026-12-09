/**
 * Pronunciation on a fresh translation, end to end.
 *
 * Spec:
 * - A card that is not saved yet can be heard: its signed save token names the text,
 *   so the server still never speaks free text a client sends.
 * - A forged or foreign token is refused; a language the card does not hold is not found.
 */
import type { TranslateOutput } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { signSaveToken } from "../../routes/save-token.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, HARNESS_JWT_SECRET } from "../../test-helpers/integration/web-harness.js";

const output = {
  original: "Haus",
  sourceLang: "de",
  inputType: "word",
  translations: { ru: { text: "дом", synonyms: [], examples: [] } },
} as unknown as TranslateOutput;

describe("pronouncing a fresh translation (integration)", () => {
  it("speaks the word a signed card holds", async () => {
    // Arrange
    const generateSpeech = vi.fn().mockResolvedValue({ bytes: new Uint8Array([1, 2, 3]) });
    const harness = await createWebHarness((base) => ({
      ai: { ...base.ai, generateSpeech },
      settings: Object.assign(Object.create(base.settings), {
        getTtsConfig: async () => ({ enabled: true, modelId: "test-tts", voice: "alloy", maxChars: 200 }),
      }),
      // Plans are not under test here: the learner's plan includes pronunciation.
      featureAccess: { ...base.featureAccess, listFeatures: async () => new Set(["pronunciation"]) },
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const token = signSaveToken(HARNESS_JWT_SECRET, { userId, inputType: "word", output });

    // Act
    const response = await harness.as(userId).post("/api/translate/audio", { token, lang: "de" });

    // Assert
    expect(response.body).not.toHaveProperty("code");
    expect(response.headers["content-type"]).toBe("audio/mpeg");
    expect(generateSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: "Haus" }));
  });

  it("refuses another learner's card and a language the card does not hold", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const otherId = await arrangeWebLearner(uniqueTelegramId());
    const foreign = signSaveToken(HARNESS_JWT_SECRET, { userId: otherId, inputType: "word", output });
    const own = signSaveToken(HARNESS_JWT_SECRET, { userId, inputType: "word", output });

    // Act
    const stolen = await harness.as(userId).post("/api/translate/audio", { token: foreign, lang: "de" });
    const missing = await harness.as(userId).post("/api/translate/audio", { token: own, lang: "fr" });

    // Assert
    expect(stolen.status).toBe(403);
    expect(missing.status).toBe(404);
  });
});
