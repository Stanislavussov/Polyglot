/**
 * Spec — runPhotoWords, words worth learning from a photo of a text.
 *
 * 1. The photo goes to the configured model with a hard output limit; the reply names the language
 *    of the page and the words exactly as printed, with a short translation.
 * 2. Punctuation around a word, repeats, word groups and words without a translation are dropped,
 *    and no more than MAX_PHOTO_WORDS come back.
 * 3. A photo with no readable text, or a page in the learner's own language, is `no_text`.
 * 4. The daily allowance comes from settings per plan and is checked before the AI is called; no plan
 *    and no role passes the safety cap. Every AI answer is recorded with zero credits.
 * 5. Without a language to learn nothing is sent.
 */
import { describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_WORDS } from "../photo-words.prompt.js";
import { type PhotoWordsDeps, photoWordsLimit, runPhotoWords } from "../photo-words.service.js";
import { DEFAULT_PHOTO_WORDS_CONFIG, PHOTO_WORDS_DAILY_CEILING } from "../photo-words-config.js";

const user = { id: 7, audienceGroup: "product" as const, subscriptionPlan: "free" as const };
const image = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), mediaType: "image/jpeg" as const };

function setup(reply: unknown, options: { used?: number; learning?: string[] } = {}) {
  const generateObject = vi.fn().mockResolvedValue(reply);
  const logTranslationRequest = vi.fn().mockResolvedValue(1);
  const deps = {
    settings: { getPhotoWordsConfig: vi.fn().mockResolvedValue(DEFAULT_PHOTO_WORDS_CONFIG) },
    translationRequests: {
      countRequestsInWindow: vi.fn().mockResolvedValue(options.used ?? 0),
      logTranslationRequest,
      getUserCreditsInWindow: vi.fn(),
    },
    users: {
      getSettings: vi.fn().mockResolvedValue({ nativeLang: "ru", learningLangs: options.learning ?? ["cs"] }),
    },
    ai: { generateObject },
    logEvent: vi.fn(),
  } as unknown as PhotoWordsDeps;
  return { run: () => runPhotoWords({ user, image }, deps), generateObject, logTranslationRequest };
}

const pick = (printed: string, meaning = "слово") => ({ printed, meaning });

describe("runPhotoWords", () => {
  it("sends the photo to the configured model and returns the words as printed", async () => {
    const { run, generateObject, logTranslationRequest } = setup({
      photoLang: "cs",
      picks: [pick("zastávku,", "остановку"), pick("„úroda“", "урожай")],
    });
    expect(await run()).toMatchObject({
      status: "done",
      sourceLang: "cs",
      words: [
        { text: "zastávku", translation: "остановку" },
        { text: "úroda", translation: "урожай" },
      ],
    });
    const [, , model, options] = generateObject.mock.calls[0]!;
    expect(model).toBe(DEFAULT_PHOTO_WORDS_CONFIG.modelId);
    expect(options).toMatchObject({ image, userId: user.id });
    expect(options.hardMaxTokens).toBeGreaterThan(0);
    expect(logTranslationRequest).toHaveBeenCalledTimes(1);
  });

  it("drops repeats, word groups and untranslated words, and caps the list", async () => {
    const many = Array.from({ length: MAX_PHOTO_WORDS + 5 }, (_, i) => pick(`slovo${i}`));
    const { run } = setup({
      photoLang: "cs",
      picks: [pick("dům"), pick("Dům"), pick("na shledanou"), pick("les", " "), ...many],
    });
    const outcome = await run();
    if (outcome.status !== "done") throw new Error(outcome.status);
    expect(outcome.words).toHaveLength(MAX_PHOTO_WORDS);
    expect(outcome.words.slice(0, 2).map((word) => word.text)).toEqual(["dům", "slovo0"]);
  });

  it.each([
    ["nothing readable", { photoLang: "", picks: [] }],
    ["the learner's own language", { photoLang: "ru", picks: [pick("дом")] }],
  ])("says there is no text for %s", async (_name, reply) => {
    const { run, logTranslationRequest } = setup(reply);
    expect(await run()).toEqual({ status: "no_text" });
    expect(logTranslationRequest).toHaveBeenCalledTimes(1);
  });

  it("stops at the plan's daily allowance before calling the AI", async () => {
    const { run, generateObject } = setup({}, { used: DEFAULT_PHOTO_WORDS_CONFIG.dailyByPlan.free! });
    expect(await run()).toMatchObject({ status: "limit" });
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("asks for a language to learn first", async () => {
    const { run, generateObject } = setup({}, { learning: ["ru"] });
    expect(await run()).toEqual({ status: "no_languages" });
    expect(generateObject).not.toHaveBeenCalled();
  });
});

describe("photoWordsLimit", () => {
  const limitFor = (dailyByPlan: Record<string, number | null>, audienceGroup: "product" | "admin" = "product") =>
    photoWordsLimit({ ...user, audienceGroup }, { dailyByPlan });

  it("reads the plan, gives 0 to a missing one and never passes the safety cap", () => {
    expect(limitFor({ free: 5 })).toBe(5);
    expect(limitFor({})).toBe(0);
    expect(limitFor({ free: null })).toBe(PHOTO_WORDS_DAILY_CEILING);
    expect(limitFor({ free: 1_000_000 })).toBe(PHOTO_WORDS_DAILY_CEILING);
    expect(limitFor({ free: 5 }, "admin")).toBe(PHOTO_WORDS_DAILY_CEILING);
  });
});
