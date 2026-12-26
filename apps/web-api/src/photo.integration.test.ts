/**
 * Spec — words from a photo over the real app and database.
 *
 * 1. A JPEG comes back as the page's language and its words; nothing is saved, and no normal
 *    translations are used. The daily allowance counts photos.
 * 2. Only a JPEG from a signed-in learner reaches the AI.
 * 3. Any other word can be looked up; Save puts the full card in the dictionary once, as one
 *    normal translation.
 * 4. The translation of the whole photo is for Plus and Pro (migration 0101 gives it to them): others are refused before
 *    the AI is called. The language may be one we do not teach, found by the AI or named by the learner.
 * 5. It saves nothing, spends no normal translations, and has a daily ceiling of its own, counted in the learner's calendar day.
 */
import { getDb, translationRequestRepository, translationRequests, userRepository } from "@polyglot/adapter-db";
import {
  type AIPort,
  DEFAULT_PHOTO_TRANSLATE_CONFIG,
  DEFAULT_PHOTO_WORDS_CONFIG,
  DEFAULT_QUICK_LOOKUP_CONFIG,
  learnerDay,
} from "@polyglot/core";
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
      body: { ...word, translation: "harvest", saved: false, canSave: true },
    });
    expect(await credits()).toBe(0);

    // The second comes while the first is still being made, as after a change of network.
    const [saved, repeated] = await Promise.all([
      web.call(cookie, "POST", "/api/photo/save", word),
      web.call(cookie, "POST", "/api/photo/save", word),
    ]);
    expect(repeated).toEqual(saved);
    expect(saved).toMatchObject({ status: 200, body: { entryId: expect.any(Number) } });
    expect(await web.call(cookie, "POST", "/api/photo/save", word)).toEqual(saved);
    expect(await credits()).toBe(1);

    // Met again in a lesson, with its sentence: the card is there already.
    const met = { ...word, context: "Letos byla dobrá úroda." };
    expect(await web.call(cookie, "POST", "/api/photo/lookup", met)).toMatchObject({
      status: 200,
      body: { saved: true },
    });
    expect(await web.call(cookie, "POST", "/api/photo/save", met)).toEqual(saved);
  });
});

describe("a photo translated in place", () => {
  const MENU = {
    photoLang: "tr",
    alsoLangs: [],
    blocks: [{ printed: "Mercimek çorbası", rendered: "Lentil soup", box: [100, 50, 200, 550] }],
  };

  async function setUpTranslate(plan: "free" | "plus" | "pro", photosPerDay = 5) {
    const generateObject = vi.fn<NonNullable<AIPort["generateObject"]>>(async (_prompt, schema) => schema.parse(MENU));
    const web = await createWebHarness({
      ai: { ...deterministicTranslateAi(), generateObject },
      settings: {
        getPhotoTranslateConfig: vi
          .fn()
          .mockResolvedValue({ ...DEFAULT_PHOTO_TRANSLATE_CONFIG, dailyByPlan: { [plan]: photosPerDay } }),
      },
    });
    const telegramId = uniqueTelegramId();
    const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "en", learningLangs: ["cs"], plan });
    const { cookie } = await web.login(telegramId);
    const translate = async (query = "", payload: Buffer = JPEG) => {
      const res = await web.app.inject({
        method: "POST",
        url: `/api/photo/translate${query}`,
        headers: { origin: WEB_ORIGIN, "content-type": "image/jpeg", cookie },
        payload,
      });
      return { status: res.statusCode, body: res.json() as Record<string, unknown> };
    };
    const credits = () => translationRequestRepository.getUserCreditsInWindow(userId, LONG_AGO);
    return { translate, generateObject, credits, userId };
  }

  it("gives Plus the text of the photo with its places, up to the daily ceiling and for no translations", async () => {
    const { translate, generateObject, credits } = await setUpTranslate("plus", 1);
    const first = await translate();
    expect(first).toMatchObject({
      status: 200,
      body: {
        sourceLang: "tr",
        otherLangs: [],
        blocks: [{ text: "Mercimek çorbası", translation: "Lentil soup", box: { x: 0.05, y: 0.1 } }],
      },
    });
    expect(await credits()).toBe(0);

    expect(await translate()).toMatchObject({ status: 429, body: { code: "limit", reason: "photo_translate" } });
    expect(generateObject).toHaveBeenCalledTimes(1);
  });

  it("counts the learner's own day: yesterday's photo is free again, and the limit ends at their midnight", async () => {
    const { translate, userId } = await setUpTranslate("plus", 1);
    // Far from UTC, so a day counted in UTC or in a sliding 24 hours gives another answer.
    const settings = await userRepository.getSettings(userId);
    await userRepository.updateSettings(userId, {
      interfaceLang: "en",
      nativeLang: "en",
      learningLangs: settings?.learningLangs ?? [],
      timezone: "Pacific/Kiritimati",
    });
    const { start, end } = learnerDay({ timezone: "Pacific/Kiritimati" });
    await getDb()
      .insert(translationRequests)
      .values({
        userId,
        original: "[photoTranslate]",
        creditCost: 0,
        createdAt: new Date(start.getTime() - 1000),
      });
    expect(await translate()).toMatchObject({ status: 200 });
    expect(await translate()).toMatchObject({ status: 429, body: { resetAt: end.toISOString() } });
  });

  it("reads the photo as the language the learner named", async () => {
    const { translate, generateObject } = await setUpTranslate("pro");
    expect(await translate("?from=az")).toMatchObject({ status: 200, body: { sourceLang: "az" } });
    expect(generateObject.mock.calls[0]?.[0]).toContain("Azerbaijani");
  });

  it("refuses Free, a wrong language and anything but a JPEG before the AI is called", async () => {
    const free = await setUpTranslate("free");
    expect(await free.translate()).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect(free.generateObject).not.toHaveBeenCalled();

    const pro = await setUpTranslate("pro");
    expect(await pro.translate("?from=Turkish!")).toMatchObject({ status: 400, body: { code: "invalid_language" } });
    expect(await pro.translate("", Buffer.from("no"))).toMatchObject({ status: 400, body: { code: "invalid_photo" } });
    expect(pro.generateObject).not.toHaveBeenCalled();
  });
});
