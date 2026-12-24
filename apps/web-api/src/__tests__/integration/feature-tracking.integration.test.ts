/**
 * Every feature used on the website lands in the journal the admin panel reads: browser → API → Postgres.
 *
 * Spec:
 * - A screen read again and again in one sitting is one use, with the learner's plan.
 * - A finished action is a use each time; a refused one is not.
 * - An AI call made for a request carries the feature, the place, the learner and the plan.
 */
import { getDb, productEvents } from "@polyglot/adapter-db";
import { type AIPort, getTraceContext, type TraceContext, type TranslateOutput, traceChannel } from "@polyglot/core";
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

const usesOf = async (userId: number) =>
  (await getDb().select().from(productEvents))
    .filter((row) => row.userId === userId && row.event === "feature.run")
    .map((row) => [row.context, row.plan]);

describe("feature tracking (integration)", () => {
  // @business The owner sees how many people use each feature, not how many requests a page makes.
  it("counts one use for one sitting with the dictionary", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);

    for (let i = 0; i < 3; i++) expect((await browser.get("/api/dictionary")).status).toBe(200);

    await vi.waitFor(async () => expect(await usesOf(userId)).toEqual([["dictionary", "free"]]));
  });

  it("puts the AI call and the use under the same feature, and counts no refusal", async () => {
    let seen: { trace: TraceContext | undefined; channel: string | undefined } | undefined;
    const generateSpeech: AIPort["generateSpeech"] = async () => {
      seen = { trace: getTraceContext(), channel: traceChannel() };
      return { bytes: new Uint8Array([1]) } as Awaited<ReturnType<AIPort["generateSpeech"]>>;
    };
    const harness = await createWebHarness((base) => ({
      ai: { ...base.ai, generateSpeech },
      settings: Object.assign(Object.create(base.settings), {
        getTtsConfig: async () => ({ enabled: true, modelId: "test-tts", voice: "alloy", maxChars: 200 }),
      }),
      featureAccess: { ...base.featureAccess, listFeatures: async () => new Set(["pronunciation"]) },
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const token = signSaveToken(HARNESS_JWT_SECRET, { userId, inputType: "word", output });

    expect((await harness.as(userId).post("/api/translate/audio", { token, lang: "fr" })).status).toBe(404);
    expect((await harness.as(userId).post("/api/translate/audio", { token, lang: "de" })).status).toBe(200);

    expect(seen).toMatchObject({ channel: "web", trace: { feature: "pronunciation", userId, plan: "free" } });
    await vi.waitFor(async () => expect(await usesOf(userId)).toEqual([["pronunciation", "free"]]));
  });
});
