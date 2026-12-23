/**
 * Spec — words from a photo over the real app and database.
 *
 * 1. A JPEG comes back as the page's language and its words; nothing is saved, and no normal
 *    translations are used. The daily allowance counts photos.
 * 2. Only a JPEG from a signed-in learner reaches the AI.
 * 3. Any other word can be looked up; Save puts the full card in the dictionary once, as one
 *    normal translation.
 */
import { translationRequestRepository } from "@polyglot/adapter-db";
import { type AIPort, DEFAULT_PHOTO_WORDS_CONFIG, DEFAULT_QUICK_LOOKUP_CONFIG } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
const LONG_AGO = new Date(0);

async function setUp(photosPerDay = 5) {
  const full = deterministicTranslateAi();
  const photos: Uint8Array[] = [];
  const generateObject: AIPort["generateObject"] = async (prompt, schema, model, options) => {
    if (options?.image) {
      photos.push(options.image.bytes);
      return schema.parse({ photoLang: "cs", picks: [{ printed: "zastávku", meaning: "bus stop" }] });
    }
    const lookup = schema.safeParse({
      fits: true,
      textLang: "cs",
      real: true,
      lookups: [{ lang: "en", word: "harvest", syn: [] }],
    });
    return lookup.success ? lookup.data : full.generateObject!(prompt, schema, model, options);
  };
  const web = await createWebHarness({
    ai: { ...full, generateObject },
    settings: {
      getPhotoWordsConfig: vi
        .fn()
        .mockResolvedValue({ ...DEFAULT_PHOTO_WORDS_CONFIG, dailyByPlan: { free: photosPerDay } }),
      getQuickLookupConfig: vi.fn().mockResolvedValue(DEFAULT_QUICK_LOOKUP_CONFIG),
    },
  });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, {
    nativeLang: "en",
    learningLangs: ["cs"],
    plan: "free",
  });
  const { cookie } = await web.login(telegramId);
  const sendPhoto = async (payload: Buffer, headers: Record<string, string> = { cookie }) => {
    const res = await web.app.inject({
      method: "POST",
      url: "/api/photo/words",
      headers: { origin: WEB_ORIGIN, "content-type": "image/jpeg", ...headers },
      payload,
    });
    return { status: res.statusCode, body: res.json() as Record<string, unknown> };
  };
  const credits = () => translationRequestRepository.getUserCreditsInWindow(userId, LONG_AGO);
  return { web, cookie, sendPhoto, photos, credits };
}

describe("words from a photo", () => {
  it("returns the words, spends no translations and counts photos per day", async () => {
    const { sendPhoto, photos, credits } = await setUp(1);
    expect(await sendPhoto(JPEG)).toEqual({
      status: 200,
      body: { sourceLang: "cs", words: [{ text: "zastávku", translation: "bus stop" }], canSave: true },
    });
    expect(Buffer.from(photos[0]!)).toEqual(JPEG);
    expect(await credits()).toBe(0);

    expect(await sendPhoto(JPEG)).toMatchObject({ status: 429, body: { code: "limit" } });
    expect(photos).toHaveLength(1);
  });

  it("refuses a stranger and anything but a JPEG before the AI is called", async () => {
    const { sendPhoto, photos } = await setUp();
    expect((await sendPhoto(JPEG, {})).status).toBe(401);
    expect(await sendPhoto(Buffer.from("not a photo"))).toMatchObject({ status: 400, body: { code: "invalid_photo" } });
    expect(photos).toHaveLength(0);
  });

  it("looks up another word and saves a word once, as one translation", async () => {
    const { web, cookie, credits } = await setUp();
    const word = { text: "úroda", sourceLang: "cs" };
    expect(await web.call(cookie, "POST", "/api/photo/lookup", word)).toEqual({
      status: 200,
      body: { ...word, translation: "harvest" },
    });
    expect(await credits()).toBe(0);

    const saved = await web.call(cookie, "POST", "/api/photo/save", word);
    expect(saved).toMatchObject({ status: 200, body: { entryId: expect.any(Number) } });
    expect(await web.call(cookie, "POST", "/api/photo/save", word)).toEqual(saved);
    expect(await credits()).toBe(1);
  });
});
