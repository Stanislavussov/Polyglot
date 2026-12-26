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
 * - A word dealt ahead of its time is not marked down for a skip, nor for a hint that came by itself: both are kept only
 *   as answers. A hint the learner asked for does bring it sooner, as "hard" does to a flashcard met early.
 * - Playing again brings the words not played yet first, on any day and device, whichever word game they were met in.
 * - Words missed in "Feed the monster" can be asked for: they are all dealt, the learner's own and ready-made ones, though
 *   both were played today. That makes none of them due: a skip there moves no schedule.
 * - Nobody can play, or grade, another learner's words; no session, no game.
 */
import { languageRepository, vocabularyRepository, wordReviewRepository } from "@polyglot/adapter-db";
import { playSnake, type SnakeAction, type SnakeEvent, type SnakeSession } from "@polyglot/core";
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

/** A word reviewed twice before, saved with a Russian translation; due yesterday unless said otherwise. */
async function seedWord(userId: number, original: string, text: string, { dueIn = -1, interval = 6 } = {}) {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: original.includes(" ") ? "phrase" : "word",
    translations: [{ targetLangId: await langId("ru"), text, details: { synonyms: [], examples: [] } }],
  });
  for (const translation of entry.translations) {
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval,
      dueDate: new Date(Date.now() + dueIn * DAY_MS),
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
    const house = await seedWord(userId, "das Haus", "дом");
    const tree = await seedWord(userId, "Baum", "дерево");
    const browser = harness.as(userId);

    const game = gameOf(await browser.post("/api/games/snake"));
    expect(game?.languageCode).toBe("de");
    expect(game?.items.slice(0, 2)).toEqual([
      { entryId: house, answer: "das Haus", clue: "дом", clueLang: "ru", kind: "expression", due: true },
      { entryId: tree, answer: "Baum", clue: "дерево", clueLang: "ru", kind: "word", due: true },
    ]);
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

  // @business Skipping a word in a game a month before its review must not throw that month away.
  it("leaves the schedule of a word not due yet alone after a skip or an automatic hint, and only then", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    const ahead = { dueIn: 38, interval: 40 };
    const words = {
      dueSkipped: await seedWord(userId, "Baum", "дерево"),
      skipped: await seedWord(userId, "Tisch", "стол", ahead),
      autoHinted: await seedWord(userId, "Katze", "кошка", ahead),
      asked: await seedWord(userId, "Hund", "собака", ahead),
      unaided: await seedWord(userId, "Brot", "хлеб", ahead),
    };
    const stateOf = async (entryId: number) => {
      const card = await vocabularyRepository.findEntrySrsCard(userId, entryId);
      return [card?.srsInterval, card?.srsEaseFactor, card?.srsDueDate?.getTime(), card?.srsReviewCount];
    };
    const before = new Map<number, unknown>();
    for (const id of Object.values(words)) before.set(id, await stateOf(id));

    let session = gameOf(await browser.post("/api/games/snake")) as SnakeSession;
    expect(session.items.filter((item) => item.due).map((item) => item.entryId)).toEqual([words.dueSkipped]);

    // Played the way the browser plays it, each event sent as the browser sends it.
    const play = (action: SnakeAction): SnakeEvent | undefined => {
      const step = playSnake(session, action);
      session = step.session;
      return step.events[0];
    };
    const build = () => (session.board?.path ?? []).map((cell) => play({ type: "tap", cell })).at(-1);
    const miss = () => {
      // The answer backwards: as long as the answer, and wrong.
      for (const cell of [...(session.board?.path ?? [])].reverse()) play({ type: "tap", cell });
    };
    const playWord = (entryId: number | null): SnakeEvent | undefined => {
      if (entryId === words.dueSkipped || entryId === words.skipped) return play({ type: "skip" });
      if (entryId === words.asked) play({ type: "hint" });
      while (entryId === words.autoHinted && !session.hinted) miss();
      if (entryId === words.autoHinted) play({ type: "clear" });
      return build();
    };
    while (session.board) {
      const { entryId } = session.items[session.index] ?? { entryId: null };
      const event = playWord(entryId);
      if (event?.type !== "solved" && event?.type !== "skipped") throw new Error("Expected a finished word");
      if (entryId === null) continue;
      const result = event.type === "solved" ? event.result : "skipped";
      const body = { result, practice: event.practice };
      expect((await browser.post(`/api/games/snake/words/${entryId}`, body)).status).toBe(204);
    }

    expect(await stateOf(words.skipped)).toEqual(before.get(words.skipped));
    expect(await stateOf(words.autoHinted)).toEqual(before.get(words.autoHinted));
    expect(await dueInDays(userId, words.dueSkipped)).toBe(1);
    expect(await dueInDays(userId, words.asked)).toBeLessThan(ahead.dueIn);
    // A right answer ahead of time moves nothing in any mode: it is no proof of the whole interval.
    expect(await stateOf(words.unaided)).toEqual(before.get(words.unaided));
    const logged = (await wordReviewRepository.findPlayedWords(userId, ["snake"], 20)).map(({ entryId }) => entryId);
    expect(logged.sort()).toEqual(Object.values(words).sort());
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
    const first = await seedWord(userId, "Baum", "дерево");
    const second = await seedWord(userId, "Tisch", "стол");

    const again = gameOf(await harness.as(userId).post("/api/games/snake", { seen: [first] }));
    expect(again?.items[0]?.entryId).toBe(second);
    expect(again?.items.some((item) => item.entryId === first)).toBe(false);
  });

  // @business The words that did not stick in one game wait for the learner in the next one.
  it("deals the words missed in another game, and a skip there moves the schedule of none not due", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    const known = await seedWord(userId, "Baum", "дерево", { dueIn: 38, interval: 40 });
    const fresh = gameOf(await browser.post("/api/games/snake"))?.items.find((item) => item.starterId)?.starterId;
    // Out of time in "Feed the monster": written down, not graded.
    const late = { result: "missed", practice: true, lang: "de" };
    expect((await browser.post(`/api/games/feed/words/${known}`, late)).status).toBe(204);
    const missed = { id: fresh, language: "de", result: "missed" };
    expect((await browser.post("/api/games/feed/starters/played", missed)).status).toBe(204);
    for (const word of ["Tisch", "Katze", "Hund", "Brot", "Milch", "Stuhl", "Lampe", "Buch", "Blume", "Stadt", "Fisch"])
      await seedWord(userId, word, "x");

    const asked = { language: "de", seen: [known], again: [known], againStarters: [fresh] };
    const session = gameOf(await browser.post("/api/games/snake", asked));
    expect(session?.items.some((item) => item.starterId === fresh)).toBe(true);
    const index = session?.items.findIndex((item) => item.entryId === known) ?? -1;
    expect(session?.items[index]).toMatchObject({ answer: "Baum", due: false });

    const { events } = playSnake({ ...(session as SnakeSession), index }, { type: "skip" });
    expect(events[0]).toMatchObject({ type: "skipped", practice: true });
    const skipped = { result: "skipped", practice: true, lang: "de" };
    expect((await browser.post(`/api/games/snake/words/${known}`, skipped)).status).toBe(204);
    expect(await dueInDays(userId, known)).toBe(38);

    expect((await browser.post("/api/games/snake", { again: ["x"] })).status).toBe(400);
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
    const word = await seedWord(owner, "Baum", "дерево");
    const path = `/api/games/snake/words/${word}`;

    expect((await harness.as(stranger).post(path, { result: "solved" })).status).toBe(404);
    expect((await harness.as(owner).post(path, { result: "perfect" })).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/snake")).status).toBe(401);
    expect(await dueInDays(owner, word)).toBe(-1);
  });
});
