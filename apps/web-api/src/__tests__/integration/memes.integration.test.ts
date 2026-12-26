/**
 * Describing a meme, end to end: browser → /api/games/memes → AI double → the day's allowance and the dictionary.
 *
 * Spec:
 * - For testers and admins until the admin panel opens it: nobody else describes a meme or saves its words.
 * - A description comes back with a comment, fixes, a native speaker's version and words; it counts towards the day.
 * - Opened to everybody, it has a daily allowance; testers have none.
 * - A failed AI answer spends nothing; a day used up says when it begins again; none touches the normal translations.
 * - A suggested word is saved as a full card, once.
 * - A meme that is not in the set, an empty text, no session: refused.
 */
import {
  planFeatureAccessRepository,
  translationRequestRepository,
  userRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import { type AIPort, createFeatureAccess } from "@polyglot/core";
import { MEMES } from "@polyglot/core/memes";
import { describe, expect, it } from "vitest";
import { deterministicTranslateAi } from "../../../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const PATH = "/api/games/memes/descriptions";
const id = MEMES[0]?.id ?? "";
const FIX = { said: "cat want", better: "cat wants", why: "Глагол с -s." };
const WORD = { text: "beg", meaning: "умолять" };

async function setUp({ perDay = 10, group = "tester" as "tester" | "product", opened = false } = {}) {
  const judge = { down: false };
  const cards = deterministicTranslateAi();
  const generateObject: AIPort["generateObject"] = async (prompt, schema, model, options) => {
    const review = schema.safeParse({
      isEnglish: true,
      isAboutPicture: true,
      commentOnMeme: "Хорошо описали кота.",
      memeFixes: [FIX],
      nativeVersion: "The cat is begging for food.",
      memeWords: [WORD],
    });
    if (!review.success) return cards.generateObject!(prompt, schema, model, options);
    if (judge.down) throw new Error("provider down");
    return review.data;
  };
  const harness = await createWebHarness((base) => {
    const settings = Object.assign(Object.create(base.settings), {
      getMemeTalkConfig: async () => ({ modelId: "test/model", dailyByPlan: { free: perDay } }),
      ...(opened && { getFeatureGroups: async () => ({ memes: "free" }) }),
    });
    const grants = { listOpenGrants: async () => [] };
    const testAccounts = { isTestAccount: async () => false };
    return {
      ai: { ...base.ai, ...cards, generateObject },
      settings,
      featureAccess: createFeatureAccess({
        settings,
        planFeatureAccess: planFeatureAccessRepository,
        grants,
        testAccounts,
      }),
    };
  });
  const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] });
  if (group === "tester") await userRepository.updateAudienceGroup(userId, "tester");
  return { browser: harness.as(userId), harness, judge, userId };
}

describe("describing a meme (integration)", () => {
  // @business The learner tells in English what a meme shows and gets help to say it better, never a mark.
  it("answers with help and counts the description, not a translation", async () => {
    const { browser, judge, userId } = await setUp({ perDay: 1, group: "product", opened: true });
    judge.down = true;
    expect((await browser.post(PATH, { id, description: "The cat want food" })).status).toBe(502);
    judge.down = false;
    const answer = await browser.post(PATH, { id, description: "The cat want food" });
    expect(answer).toMatchObject({
      status: 200,
      body: { status: "described", fixes: [FIX], natural: "The cat is begging for food.", words: [WORD] },
    });
    const since = new Date(Date.now() - 60_000);
    expect(await translationRequestRepository.countRequestsInWindow(userId, "[memeTalk]", since)).toBe(1);
    expect(await translationRequestRepository.getUserCreditsInWindow(userId, since)).toBe(0);

    const over = await browser.post(PATH, { id, description: "A cat" });
    expect(over).toMatchObject({ status: 429, body: { code: "limit", resetAt: expect.any(String) } });
  });

  it("saves a suggested word once, as a card", async () => {
    const { browser, userId } = await setUp();
    const first = await browser.post("/api/games/memes/words", { text: WORD.text });
    expect(first.status).toBe(200);
    expect((await browser.post("/api/games/memes/words", { text: WORD.text })).body).toEqual(first.body);
    const { entryId } = first.body as { entryId: number };
    expect(await vocabularyRepository.findById(entryId)).toMatchObject({ userId, original: WORD.text });
  });

  // @business Memes are tried out by testers first.
  it("stays closed to a learner until it is opened", async () => {
    const { browser, harness } = await setUp({ group: "product" });
    expect((await browser.post(PATH, { id, description: "A cat" })).status).toBe(403);
    expect((await browser.post("/api/games/memes/words", { text: "beg" })).status).toBe(403);
    expect((await browser.get("/api/me")).body).toMatchObject({ access: { memes: "off" } });
    expect((await harness.anonymous().post(PATH, { id, description: "A cat" })).status).toBe(401);
  });

  it("refuses an unknown meme and an empty text", async () => {
    const { browser } = await setUp();
    expect((await browser.post(PATH, { id: "nope", description: "A cat" })).status).toBe(404);
    expect((await browser.post(PATH, { id, description: "  " })).status).toBe(400);
  });
});
