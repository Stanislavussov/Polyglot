/**
 * "Feed the monster", end to end: browser → /api/games/feed → core → dictionary and SRS rows.
 *
 * Spec:
 * - The learner's own due words come first; ready-made words fill the rest.
 * - A ready-made word met in the game can be saved, and then comes back as the learner's own.
 * - A fed word is scheduled later, a missed one comes back tomorrow and opens the next game.
 * - Running out of time on a word not due yet is only written down: its schedule stands, and it still opens the next
 *   game. A wrong pick of the same word brings it back tomorrow.
 * - A word saved from one studied language into another is asked for by its native meaning, in the picked language.
 * - By ear, on a plan with pronunciation: every word comes with a sound of its own and native meanings to pick from, and
 *   an answer grades it as a read one does. Without pronunciation the same request deals an ordinary game.
 * - Nobody can grade another learner's words; no session, no game.
 */
import { getDb, languageRepository, vocabularyRepository, wordReviewLog } from "@polyglot/adapter-db";
import type { FeedSession } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, type WebResponse } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const gameOf = (response: WebResponse) => (response.body as { game: FeedSession | null }).game;

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

/** By default due since yesterday. */
async function seedWord(
  userId: number,
  original: string,
  text: string,
  { interval, dueIn } = { interval: 6, dueIn: -1 },
): Promise<number> {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: "word",
    translations: [{ targetLangId: await langId("ru"), text, details: { synonyms: [], examples: [] } }],
  });
  for (const translation of entry.translations)
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval,
      dueDate: new Date(Date.now() + dueIn * DAY_MS),
      reviewCount: 2,
    });
  return entry.id;
}

async function dueInDays(userId: number, entryId: number): Promise<number> {
  const card = await vocabularyRepository.findEntrySrsCard(userId, entryId);
  return Math.round(((card?.srsDueDate?.getTime() ?? 0) - Date.now()) / DAY_MS);
}

/** Few rows in a test database: filtered here, so the app needs no query library of its own. */
const answersOf = async (userId: number) =>
  (await getDb().select().from(wordReviewLog)).filter((row) => row.userId === userId).sort((a, b) => a.id - b.id);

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

describe("feed the monster (integration)", () => {
  // @business Words met in a game can be kept, and then the game plays the learner's own dictionary.
  it("deals ready-made words to a newcomer, saves one, and deals it back as their own", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);

    const word = gameOf(await browser.post("/api/games/feed"))?.items[0];
    expect(word).toMatchObject({ entryId: null, due: false, lang: "de" });
    const saved = await browser.post("/api/games/snake/starters", { id: word?.starterId, language: word?.lang });
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };

    expect(gameOf(await browser.post("/api/games/feed"))?.items[0]).toMatchObject({ entryId, answer: word?.answer });
  });

  it("plays due words first and moves their schedule by the result", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const fed = await seedWord(userId, "Baum", "дерево");
    const missed = await seedWord(userId, "Tisch", "стол");
    const browser = harness.as(userId);

    const own = gameOf(await browser.post("/api/games/feed"))?.items.slice(0, 2);
    expect(own?.map((item) => item.entryId).sort()).toEqual([fed, missed].sort());
    expect(own?.every((item) => item.due)).toBe(true);

    expect((await browser.post(`/api/games/feed/words/${fed}`, { result: "fed" })).status).toBe(204);
    expect((await browser.post(`/api/games/feed/words/${missed}`, { result: "missed" })).status).toBe(204);
    expect(await dueInDays(userId, fed)).toBeGreaterThan(6);
    expect(await dueInDays(userId, missed)).toBe(1);

    const next = gameOf(await browser.post("/api/games/feed", { seen: [fed, missed], again: [missed] }));
    expect(next?.items[0]).toMatchObject({ entryId: missed, due: false });
  });

  // @business A word known for weeks is not forgotten because one sweet fell too fast.
  it("only writes down a late answer to a word not due, and grades a wrong pick of it", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const known = await seedWord(userId, "Baum", "дерево", { interval: 38, dueIn: 30 });
    const browser = harness.as(userId);
    const path = `/api/games/feed/words/${known}`;
    const srs = async () => (await vocabularyRepository.findEntrySrsRows(userId, known))[0];

    expect(gameOf(await browser.post("/api/games/feed"))?.items[0]).toMatchObject({ entryId: known, due: false });
    const before = await srs();
    expect((await browser.post(path, { result: "missed", practice: true, lang: "de" })).status).toBe(204);
    expect(await srs()).toEqual(before);
    expect(await dueInDays(userId, known)).toBe(30);
    expect(await answersOf(userId)).toMatchObject([
      { entryId: known, sessionType: "feed", rating: "again", given: null },
    ]);
    const next = gameOf(await browser.post("/api/games/feed", { seen: [known], again: [known] }));
    expect(next?.items[0]).toMatchObject({ entryId: known, due: false });

    const wrong = { result: "missed", practice: false, given: "Tisch", lang: "de" };
    expect((await browser.post(path, wrong)).status).toBe(204);
    expect(await dueInDays(userId, known)).toBe(1);
    expect(await answersOf(userId)).toHaveLength(2);
  });

  it("asks in the native language, in the picked one or in all of them", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const entry = await vocabularyRepository.create(userId, {
      original: "Fractional",
      sourceLangId: await langId("en"),
      inputType: "word",
      nativeMeaning: "дробный",
      translations: [{ targetLangId: await langId("de"), text: "gebrochen", details: { synonyms: [], examples: [] } }],
    });
    for (const translation of entry.translations)
      await vocabularyRepository.updateSrsState(translation.id, {
        easeFactor: 2.5,
        interval: 6,
        dueDate: new Date(Date.now() - DAY_MS),
        reviewCount: 2,
      });
    const browser = harness.as(userId);

    const german = gameOf(await browser.post("/api/games/feed", { language: "de" }));
    expect(german?.items[0]).toMatchObject({ entryId: entry.id, clue: "дробный", answer: "gebrochen" });
    expect(new Set(german?.items.flatMap((item) => item.options.map((option) => option.lang)))).toEqual(
      new Set(["de"]),
    );
    expect(gameOf(await browser.post("/api/games/feed", { language: "all" }))?.items.length).toBeGreaterThan(0);
  });

  // @business A learner who reads a word may still not know it by ear.
  it("lets a word be heard, its meaning picked, and grades the answer", async () => {
    const { harness, generateSpeech } = await harnessWithSpeech(["pronunciation"]);
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const word = await seedWord(userId, "Baum", "дерево");
    const browser = harness.as(userId);

    const response = await browser.post("/api/games/feed", { byEar: true });
    expect(response.body).toMatchObject({ audio: "ok" });
    const [own, readyMade] = gameOf(response)?.items ?? [];
    expect(own).toMatchObject({ entryId: word, answer: "Baum", clue: "дерево", byEar: true, due: true });
    expect(own?.options[own.right]).toEqual({ text: "дерево", meaning: "Baum", lang: "ru" });
    expect(own?.options.every((option) => option.lang === "ru")).toBe(true);

    expect((await browser.get(`/api/dictionary/${word}/audio/de`)).status).toBe(200);
    expect(generateSpeech).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Baum" }));
    const starter = new URLSearchParams({ id: readyMade?.starterId ?? "", language: "de" });
    expect((await browser.get(`/api/games/snake/starters/audio?${starter}`)).status).toBe(200);
    expect(generateSpeech).toHaveBeenLastCalledWith(expect.objectContaining({ text: readyMade?.answer }));

    expect((await browser.post(`/api/games/feed/words/${word}`, { result: "fed", lang: "de" })).status).toBe(204);
    expect(await dueInDays(userId, word)).toBeGreaterThan(6);
  });

  it("deals words to read when the plan has no pronunciation", async () => {
    const { harness } = await harnessWithSpeech([]);
    const response = await harness
      .as(await arrangeWebLearner(uniqueTelegramId()))
      .post("/api/games/feed", { byEar: true });
    expect(response.body).toMatchObject({ audio: "locked" });
    const items = gameOf(response)?.items ?? [];
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((item) => item.byEar)).toBe(false);
  });

  it("refuses another learner's word, an unknown result, a malformed start and a visitor with no session", async () => {
    const harness = await createWebHarness();
    const owner = await arrangeWebLearner(uniqueTelegramId());
    const stranger = await arrangeWebLearner(uniqueTelegramId());
    const word = await seedWord(owner, "Baum", "дерево");
    const path = `/api/games/feed/words/${word}`;

    expect((await harness.as(stranger).post(path, { result: "fed" })).status).toBe(404);
    expect((await harness.as(owner).post(path, { result: "perfect" })).status).toBe(400);
    expect((await harness.as(owner).post("/api/games/feed", { again: ["x"] })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/feed")).status).toBe(401);
    expect(await dueInDays(owner, word)).toBe(-1);
  });
});
