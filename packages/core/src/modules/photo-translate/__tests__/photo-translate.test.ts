/**
 * Spec — runPhotoTranslate, a photo of any text read in the learner's native language.
 *
 * 1. The photo goes to the configured model with a hard output limit; every piece of text comes back with its
 *    translation and its place as fractions of the photo.
 * 2. The language may be any at all, also one we do not teach. The other languages a short sign could be in are
 *    named, without repeats, the detected one or the native one.
 * 3. A language named by the learner is told to the model, wins over the detected one, and leaves nothing to ask.
 * 4. A block without text or translation is dropped; one with an unusable place is kept without a place.
 * 5. No readable text is `no_text`; a page wholly in the native language is `own_language`.
 * 6. The day's allowance, 25 on Plus and 30 on Pro, is checked before the AI is called. Every answer is recorded with zero credits.
 */
import { describe, expect, it, vi } from "vitest";
import { type PhotoTranslateDeps, runPhotoTranslate } from "../photo-translate.service.js";
import { DEFAULT_PHOTO_TRANSLATE_CONFIG } from "../photo-translate-config.js";

const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "pro" as const };
const image = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), mediaType: "image/jpeg" as const };

const sign = (over: Record<string, unknown> = {}) => ({
  box: [100, 200, 300, 700],
  printed: "Lütfen sıraya\ngiriniz",
  rendered: "Встаньте в очередь",
  ...over,
});

function setup(reply: unknown, options: { used?: number; plan?: "free" | "plus" | "pro" } = {}) {
  const generateObject = vi.fn().mockResolvedValue(reply);
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getPhotoTranslateConfig: vi.fn().mockResolvedValue(DEFAULT_PHOTO_TRANSLATE_CONFIG) },
    translationRequests: {
      countRequestsInWindow: vi.fn().mockResolvedValue(options.used ?? 0),
      logTranslationRequest,
      getUserCreditsInWindow: vi.fn(),
    },
    users: { getSettings: vi.fn().mockResolvedValue({ nativeLang: "ru", learningLangs: ["cs"] }) },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as PhotoTranslateDeps;
  return {
    run: (fromLang: string | null = null) =>
      runPhotoTranslate({ user: { ...user, subscriptionPlan: options.plan ?? "pro" }, image, fromLang }, deps),
    generateObject,
    logTranslationRequest,
  };
}

describe("runPhotoTranslate", () => {
  it("returns each piece of text with its translation and its place", async () => {
    const { run, generateObject, logTranslationRequest } = setup({ photoLang: "tr", alsoLangs: [], blocks: [sign()] });
    expect(await run()).toEqual({
      status: "done",
      sourceLang: "tr",
      otherLangs: [],
      blocks: [
        {
          text: "Lütfen sıraya giriniz",
          translation: "Встаньте в очередь",
          box: { x: 0.2, y: 0.1, width: expect.closeTo(0.5), height: expect.closeTo(0.2) },
        },
      ],
    });
    const [, , model, options] = generateObject.mock.calls[0]!;
    expect(model).toBe(DEFAULT_PHOTO_TRANSLATE_CONFIG.modelId);
    expect(options).toMatchObject({ image, userId: user.id });
    expect(options.hardMaxTokens).toBeGreaterThan(0);
    expect(logTranslationRequest).toHaveBeenCalledWith(user.id, "[photoTranslate]", "tr", ["ru"], 0);
  });

  it("names the other languages a short sign could be in", async () => {
    const { run } = setup({
      photoLang: "HR",
      alsoLangs: ["bs", "sr", "bs", "hr", "ru", "Slovenian"],
      blocks: [sign()],
    });
    expect(await run()).toMatchObject({ sourceLang: "hr", otherLangs: ["bs", "sr"] });
  });

  it("reads the photo in the language the learner named", async () => {
    const { run, generateObject } = setup({ photoLang: "hr", alsoLangs: ["bs"], blocks: [sign()] });
    expect(await run("sl")).toMatchObject({ sourceLang: "sl", otherLangs: [] });
    expect(generateObject.mock.calls[0]![0]).toContain('"sl"');
  });

  it("drops empty blocks and keeps a block without a usable place", async () => {
    const { run } = setup({
      photoLang: "tr",
      alsoLangs: [],
      blocks: [
        sign({ rendered: " " }),
        sign({ printed: "" }),
        sign({ box: [1, 2, 3] }),
        sign({ box: [300, 0, 100, 50] }),
        sign({ box: [-50, 0, 500, 1200] }),
      ],
    });
    const outcome = await run();
    if (outcome.status !== "done") throw new Error(outcome.status);
    expect(outcome.blocks.map((block) => block.box)).toEqual([null, null, { x: 0, y: 0, width: 1, height: 0.5 }]);
  });

  it.each([
    ["nothing readable", { photoLang: "", alsoLangs: [], blocks: [] }, "no_text"],
    ["only prices", { photoLang: "tr", alsoLangs: [], blocks: [] }, "no_text"],
    ["the native language", { photoLang: "ru", alsoLangs: [], blocks: [] }, "own_language"],
  ])("explains a photo with %s", async (_name, reply, status) => {
    const { run, logTranslationRequest } = setup(reply);
    expect(await run()).toEqual({ status });
    expect(logTranslationRequest).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["plus", 25],
    ["pro", 30],
    // Free has the feature only by a personal grant, and a grant must not open a door with nothing behind it.
    ["free", 25],
  ] as const)("on %s stops after %i photos, before calling the AI", async (plan, limit) => {
    const reply = { photoLang: "tr", alsoLangs: [], blocks: [sign()] };
    expect(await setup(reply, { plan, used: limit - 1 }).run()).toMatchObject({ status: "done" });
    const { run, generateObject } = setup(reply, { plan, used: limit });
    expect(await run()).toMatchObject({ status: "limit" });
    expect(generateObject).not.toHaveBeenCalled();
  });
});
