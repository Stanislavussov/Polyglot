/**
 * What every game and mode leaves behind, end to end: browser → API → the journal → the admin panel's numbers.
 *
 * Spec:
 * - Every answer is kept with how it went, a mistake with what was answered instead; a ready-made word too.
 * - A right answer that is only practice is kept but moves no schedule.
 * - An answer sent twice after a lost reply is counted and graded once.
 * - An answer that arrives later keeps its own time; a wrong clock counts as now.
 * - A page opened before the release still sends its bare results.
 * - The funnel counts people per mode; kids mode is counted with no account.
 */
import { randomUUID } from "node:crypto";
import {
  getDb,
  languageRepository,
  practiceStatsRepository,
  productEvents,
  vocabularyRepository,
  wordReviewLog,
} from "@polyglot/adapter-db";
import type { FeedSession } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Few rows in a test database: filtered here, so the app needs no query library of its own. */
const answersOf = async (userId: number) =>
  (await getDb().select().from(wordReviewLog)).filter((row) => row.userId === userId).sort((a, b) => a.id - b.id);
const eventsOf = async (userId: number | null) =>
  (await getDb().select().from(productEvents)).filter((row) => row.userId === userId).sort((a, b) => a.id - b.id);

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

/** Reviewed twice, due in `days`. */
async function seedWord(userId: number, original: string, days: number): Promise<number> {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: "word",
    translations: [{ targetLangId: await langId("ru"), text: "слово", details: { synonyms: [], examples: [] } }],
  });
  for (const { id } of entry.translations)
    await vocabularyRepository.updateSrsState(id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(Date.now() + days * DAY_MS),
      reviewCount: 2,
    });
  return entry.id;
}

const srsOf = async (userId: number, entryId: number) =>
  (await vocabularyRepository.findEntrySrsRows(userId, entryId)).map((row) => [row.srsReviewCount, row.srsInterval]);

describe("the journal of games and modes (integration)", () => {
  // @business Every mistake in a game is kept, so the learner's knowledge can be analysed later.
  it("keeps each answer with how it went, graded once however often it is sent", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    const original = `Tisch${randomUUID().slice(0, 8)}`;
    const due = await seedWord(userId, original, -1);
    const ahead = await seedWord(userId, "Baum", 5);
    const at = new Date(Date.now() - 2 * DAY_MS).toISOString();

    const missed = { result: "missed", lang: "de", given: "Stuhl", answerId: randomUUID(), at };
    expect((await browser.post(`/api/games/feed/words/${due}`, missed)).status).toBe(204);
    const graded = await srsOf(userId, due);
    expect((await browser.post(`/api/games/feed/words/${due}`, missed)).status).toBe(204);
    expect(await srsOf(userId, due)).toEqual(graded);

    const before = await srsOf(userId, ahead);
    const practice = { result: "fed", practice: true, lang: "de", answerId: randomUUID(), at: "2001-01-01T00:00:00Z" };
    expect((await browser.post(`/api/games/feed/words/${ahead}`, practice)).status).toBe(204);
    expect(await srsOf(userId, ahead)).toEqual(before);

    const solved = { result: "helped", misses: 500, given: "x".repeat(500), lang: "de" };
    expect((await browser.post(`/api/games/snake/words/${ahead}`, solved)).status).toBe(204);

    const answers = await answersOf(userId);
    expect(answers).toMatchObject([
      { entryId: due, sessionType: "feed", rating: "again", given: "Stuhl", lang: "de", misses: 0 },
      { entryId: ahead, sessionType: "feed", rating: "good", given: null },
      { entryId: ahead, sessionType: "snake", rating: "hard", misses: 100, given: "x".repeat(200) },
    ]);
    expect(answers[0]?.reviewedAt.toISOString()).toBe(at);
    expect(Date.now() - (answers[1]?.reviewedAt.getTime() ?? 0)).toBeLessThan(DAY_MS);

    const words = await practiceStatsRepository.missedWords(30, 1000);
    expect(words.find(({ word }) => word === original.toLowerCase())).toMatchObject({
      lang: "de",
      readyMade: false,
      answers: 1,
      mistakes: 1,
      users: 1,
      given: "Stuhl",
    });
  });

  it("keeps a mistake in a ready-made word, by its own name", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    const { game } = (await browser.post("/api/games/feed")).body as { game: FeedSession };
    const id = game.items[0]?.starterId;

    const body = { id, language: "de", result: "missed", given: "falsch" };
    expect((await browser.post("/api/games/feed/starters/played", body)).status).toBe(204);
    expect((await browser.post("/api/games/snake/starters/played", { ...body, result: "skipped" })).status).toBe(204);
    expect(await answersOf(userId)).toMatchObject([
      { entryId: null, starterId: id, lang: "de", sessionType: "feed", rating: "again", given: "falsch" },
      { entryId: null, starterId: id, lang: "de", sessionType: "snake", rating: "again" },
    ]);

    const played = "/api/games/feed/starters/played";
    expect((await browser.post(played, { ...body, id: "no such word" })).status).toBe(404);
    expect((await browser.post(played, { ...body, result: "toString" })).status).toBe(400);
    expect((await harness.anonymous().post(played, body)).status).toBe(401);
  });

  it("writes the grade of a card too, and refuses practice on another learner's word", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const stranger = await arrangeWebLearner(uniqueTelegramId());
    const word = await seedWord(userId, "Baum", -1);
    const path = `/api/games/feed/words/${word}`;

    expect((await harness.as(stranger).post(path, { result: "fed", practice: true })).status).toBe(404);
    expect((await harness.as(userId).post(`/api/review/${word}`, { rating: "hard", seen: [word] })).status).toBe(200);
    expect((await harness.as(userId).post(path, { result: "missed" })).status).toBe(204);
    expect(await answersOf(userId)).toMatchObject([
      { sessionType: "web", rating: "hard" },
      { sessionType: "feed", rating: "again", answerId: null },
    ]);
  });

  // @business Kids mode keeps nothing about the child with the parent's account.
  it("counts the steps of a mode per person, and kids mode with nobody's name", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const browser = harness.as(userId);
    for (const step of ["opened", "started", "finished", "saved"])
      expect((await browser.post("/api/practice/steps", { mode: "snake", step })).status).toBe(204);
    expect((await browser.post("/api/practice/steps", { mode: "kids", step: "started" })).status).toBe(204);
    expect((await browser.post("/api/practice/steps", { mode: "chess", step: "opened" })).status).toBe(400);
    expect((await harness.anonymous().post("/api/practice/steps", { mode: "snake", step: "opened" })).status).toBe(401);

    const mine = await eventsOf(userId);
    expect(mine.map(({ event, context }) => [event, context])).toEqual([
      ["practice.opened", "snake"],
      ["practice.started", "snake"],
      ["practice.finished", "snake"],
      ["practice.saved", "snake"],
    ]);
    const kids = (await eventsOf(null)).filter(({ context }) => context === "kids").at(-1);
    expect(kids).toMatchObject({ event: "practice.started", userId: null, plan: null });
    const steps = await practiceStatsRepository.steps(1);
    expect(steps.find(({ mode, event }) => mode === "snake" && event === "practice.saved")?.users).toBeGreaterThan(0);
    expect(await practiceStatsRepository.answers(1)).toBeInstanceOf(Array);
    expect(await practiceStatsRepository.mistakeKinds(1)).toBeInstanceOf(Array);
  });
});
