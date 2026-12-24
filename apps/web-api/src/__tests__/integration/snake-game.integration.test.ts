/**
 * Web word game, end to end: browser → /api/games/snake → core engine → SRS rows.
 *
 * Spec:
 * - The game is dealt from the learner's own words in the language they study, clued in their native one;
 *   places their dictionary leaves empty go to ready-made words of their level.
 * - A game opens with short single words; phrases come after them.
 * - A ready-made word can be saved into the dictionary once, by its id; an unknown id or a language not studied cannot.
 * - The learner chooses which of their languages to play: no word or clue in another studied one gets in.
 *   Only a mix, when asked for, brings all of them.
 * - Each word played moves its review schedule as a flashcard would: solved later, skipped back to tomorrow.
 * - Playing again brings the words not played yet first, on any day and device, whichever word game they were met in.
 * - Nobody can play, or grade, another learner's words; no session, no game.
 */
import { languageRepository, vocabularyRepository } from "@polyglot/adapter-db";
import { playSnake, type SnakeSession } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, type WebResponse } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const gameOf = (response: WebResponse) => (response.body as { game: SnakeSession | null }).game;

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

/** A word reviewed twice before and due yesterday, saved with a Russian translation. */
async function seedDueWord(userId: number, original: string, text: string): Promise<number> {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: original.includes(" ") ? "phrase" : "word",
    translations: [{ targetLangId: await langId("ru"), text, details: { synonyms: [], examples: [] } }],
  });
  for (const translation of entry.translations) {
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(Date.now() - DAY_MS),
      reviewCount: 2,
    });
  }
  return entry.id;
}

async function dueInDays(userId: number, entryId: number): Promise<number> {
  const card = await vocabularyRepository.findEntrySrsCard(userId, entryId);
  return Math.round(((card?.srsDueDate?.getTime() ?? 0) - Date.now()) / DAY_MS);
}

describe("web word game (integration)", () => {
  // @business A brand-new learner can play at once, and keeps the words they liked.
  it("deals ready-made words to a learner with no words and saves the ones they pick", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);

    const game = gameOf(await browser.post("/api/games/snake"));
    const word = game?.items[0];
    expect(game?.items.every((item) => item.entryId === null && item.starterId)).toBe(true);

    const body = { id: word?.starterId, language: "de" };
    const saved = await browser.post("/api/games/snake/starters", body);
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };
    const entry = await vocabularyRepository.findById(entryId);
    expect(entry).toMatchObject({ userId, original: word?.answer, sourceLangId: await langId("de") });
    expect((await browser.post("/api/games/snake/starters", body)).body).toEqual({ entryId });

    expect((await browser.post("/api/games/snake/starters", { ...body, id: "no such word" })).status).toBe(404);
    expect((await browser.post("/api/games/snake/starters", { ...body, language: "fr" })).status).toBe(404);
    expect((await harness.anonymous().post("/api/games/snake/starters", body)).status).toBe(401);
  });

  // @business A minute of play is a review: what the learner builds or skips moves their schedule.
  it("deals the learner's words and reschedules each one by how it was played", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const house = await seedDueWord(userId, "das Haus", "дом");
    const tree = await seedDueWord(userId, "Baum", "дерево");
    const browser = harness.as(userId);

    const game = gameOf(await browser.post("/api/games/snake"));
    expect(game?.languageCode).toBe("de");
    // Short single words open the game; the phrase waits for the fourth board.
    expect(game?.items[0]).toEqual({ entryId: tree, answer: "Baum", clue: "дерево", clueLang: "ru", kind: "word" });
    expect(game?.items[3]).toEqual({
      entryId: house,
      answer: "das Haus",
      clue: "дом",
      clueLang: "ru",
      kind: "expression",
    });
    expect(game?.items.filter((item) => item.entryId === null)).toHaveLength(8);

    // The JSON that reached the browser is a playable game: walking its path solves the first word.
    let session = game as SnakeSession;
    let events: unknown[] = [];
    for (const cell of session.board?.path ?? []) ({ session, events } = playSnake(session, { type: "tap", cell }));
    expect(events).toEqual([expect.objectContaining({ type: "solved", result: "solved" })]);

    expect((await browser.post(`/api/games/snake/words/${house}`, { result: "solved" })).status).toBe(204);
    expect((await browser.post(`/api/games/snake/words/${tree}`, { result: "skipped" })).status).toBe(204);
    expect(await dueInDays(userId, house)).toBeGreaterThan(6);
    expect(await dueInDays(userId, tree)).toBe(1);
  });

  // @business Learning two languages, a learner can practise one without the other getting in the way.
  it("plays the chosen language alone and mixes them only on request", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en", "cs"] });
    const entry = await vocabularyRepository.create(userId, {
      original: "water",
      sourceLangId: await langId("en"),
      inputType: "word",
      nativeMeaning: "вода",
      translations: [{ targetLangId: await langId("cs"), text: "voda", details: { synonyms: [], examples: [] } }],
    });
    const browser = harness.as(userId);
    const play = async (language: string) => gameOf(await browser.post("/api/games/snake", { language }));

    for (const [language, answer] of [
      ["en", "water"],
      ["cs", "voda"],
    ] as const) {
      const game = await play(language);
      expect(game?.languageCode).toBe(language);
      expect(game?.items[0]).toMatchObject({ entryId: entry.id, answer, clue: "вода", clueLang: "ru" });
      expect(new Set(game?.items.map((item) => item.clueLang))).toEqual(new Set(["ru"]));
    }
    const mix = await play("all");
    expect(mix?.languageCode).toBe("all");
    expect(new Set(mix?.items.map((item) => item.lang))).toEqual(new Set(["en", "cs"]));
    expect(mix?.items.filter((item) => item.entryId === entry.id)).toHaveLength(1);
  });

  it("brings the words not played yet first in the next game", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const first = await seedDueWord(userId, "Baum", "дерево");
    const second = await seedDueWord(userId, "Tisch", "стол");

    const again = gameOf(await harness.as(userId).post("/api/games/snake", { seen: [first] }));
    expect(again?.items[0]?.entryId).toBe(second);
    expect(again?.items.some((item) => item.entryId === first)).toBe(false);
  });

  // @business Coming back on another day or another phone, a learner meets new words, not the first ones again.
  it("remembers in every word game what was played in any of them, with nothing kept in the browser", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    const played = gameOf(await browser.post("/api/games/snake"))?.items.map((item) => item.starterId) ?? [];
    expect(played).toHaveLength(10);
    for (const id of played) {
      const answer = { id, language: "de", result: "solved" };
      expect((await browser.post("/api/games/snake/starters/played", answer)).status).toBe(204);
    }
    for (const game of ["snake", "feed", "explain"]) {
      const { items } = (await browser.post(`/api/games/${game}`)).body.game as { items: { starterId?: string }[] };
      expect(items.length, game).toBeGreaterThan(0);
      expect(
        items.filter((item) => played.includes(item.starterId)),
        game,
      ).toEqual([]);
    }
    const stranger = gameOf(await harness.as(await arrangeWebLearner(uniqueTelegramId())).post("/api/games/snake"));
    expect(stranger?.items).toHaveLength(10);
  });

  it("refuses to grade another learner's word, an unknown result, and a visitor with no session", async () => {
    const harness = await createWebHarness();
    const owner = await arrangeWebLearner(uniqueTelegramId());
    const stranger = await arrangeWebLearner(uniqueTelegramId());
    const word = await seedDueWord(owner, "Baum", "дерево");
    const path = `/api/games/snake/words/${word}`;

    expect((await harness.as(stranger).post(path, { result: "solved" })).status).toBe(404);
    expect((await harness.as(owner).post(path, { result: "perfect" })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/snake")).status).toBe(401);
    expect(await dueInDays(owner, word)).toBe(-1);
  });
});
