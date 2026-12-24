/**
 * "Word customs", end to end: browser → /api/games/customs → core → dictionary rows.
 *
 * Spec:
 * - A Russian speaker who learns English gets ten passports of the level they picked, or of their own level.
 * - A word met in the game can be saved once, with the set's own translation, and the next deal knows it.
 * - A learner of other languages gets no game and saves nothing.
 * - A malformed request, an unknown word and a visitor with no session are refused.
 */
import { userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { CustomsGame } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, type WebResponse } from "../../test-helpers/integration/web-harness.js";

const gameOf = (response: WebResponse) => (response.body as { game: CustomsGame | null }).game;

describe("word customs (integration)", () => {
  // @business The learner studies the level they want, not the one they are at, and keeps the words they meet.
  it("deals the picked level, saves a word once and knows it in the next game", async () => {
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de", "en"] });
    await userRepository.setLanguageLevel(userId, "en", "B2");
    const browser = harness.as(userId);

    expect(gameOf(await browser.post("/api/games/customs"))?.level).toBe("B2");
    const game = gameOf(await browser.post("/api/games/customs", { level: "C1" }));
    expect(game).toMatchObject({ level: "C1", language: "en", session: { dealt: 10 } });
    const word = game?.session.items[0];
    expect(word?.entryId).toBeNull();

    const saved = await browser.post("/api/games/customs/words", { id: word?.id });
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };
    expect((await browser.post("/api/games/customs/words", { id: word?.id })).body).toEqual({ entryId });
    expect(await vocabularyRepository.findEntrySrsCard(userId, entryId)).toMatchObject({
      original: word?.id,
      text: word?.meaning,
    });

    const next = gameOf(await browser.post("/api/games/customs", { level: "C1", again: [word?.id] }));
    expect(next?.session.items.find(({ id }) => id === word?.id)?.entryId).toBe(entryId);
  });

  it("has nothing for a learner whose languages it has no set for", async () => {
    const harness = await createWebHarness();
    const browser = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de"] }));
    const start = await browser.post("/api/games/customs");
    expect(start.status).toBe(200);
    expect(gameOf(start)).toBeNull();
    expect((await browser.post("/api/games/customs/words", { id: "stool" })).status).toBe(404);
  });

  it("refuses an unknown level, a word that is not in the set and a visitor with no session", async () => {
    const harness = await createWebHarness();
    const browser = harness.as(await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["en"] }));
    expect((await browser.post("/api/games/customs", { level: "A1" })).status).toBe(400);
    expect((await browser.post("/api/games/customs/words", { id: "any text" })).status).toBe(404);
    expect((await browser.post("/api/games/customs/words", {})).status).toBe(400);
    expect((await harness.anonymous().post("/api/games/customs")).status).toBe(401);
  });
});
