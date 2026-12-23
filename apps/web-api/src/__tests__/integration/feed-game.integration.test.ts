/**
 * "Feed the monster", end to end: browser → /api/games/feed → core → dictionary and SRS rows.
 *
 * Spec:
 * - The learner's own due words come first; ready-made words fill the rest.
 * - A ready-made word met in the game can be saved, and then comes back as the learner's own.
 * - A fed word is scheduled later, a missed one comes back tomorrow and opens the next game.
 * - A word saved from one studied language into another is asked for by its native meaning, in the picked language.
 * - Nobody can grade another learner's words; no session, no game.
 */
import { languageRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { FeedSession } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, type WebResponse } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const gameOf = (response: WebResponse) => (response.body as { game: FeedSession | null }).game;

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

async function seedDueWord(userId: number, original: string, text: string): Promise<number> {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: "word",
    translations: [{ targetLangId: await langId("ru"), text, details: { synonyms: [], examples: [] } }],
  });
  for (const translation of entry.translations)
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(Date.now() - DAY_MS),
      reviewCount: 2,
    });
  return entry.id;
}

async function dueInDays(userId: number, entryId: number): Promise<number> {
  const card = await vocabularyRepository.findEntrySrsCard(userId, entryId);
  return Math.round(((card?.srsDueDate?.getTime() ?? 0) - Date.now()) / DAY_MS);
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
    const fed = await seedDueWord(userId, "Baum", "дерево");
    const missed = await seedDueWord(userId, "Tisch", "стол");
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

  it("refuses another learner's word, an unknown result, a malformed start and a visitor with no session", async () => {
    const harness = await createWebHarness();
    const owner = await arrangeWebLearner(uniqueTelegramId());
    const stranger = await arrangeWebLearner(uniqueTelegramId());
    const word = await seedDueWord(owner, "Baum", "дерево");
    const path = `/api/games/feed/words/${word}`;

    expect((await harness.as(stranger).post(path, { result: "fed" })).status).toBe(404);
    expect((await harness.as(owner).post(path, { result: "perfect" })).status).toBe(400);
    expect((await harness.as(owner).post("/api/games/feed", { again: ["x"] })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/feed")).status).toBe(401);
    expect(await dueInDays(owner, word)).toBe(-1);
  });
});
