/**
 * Web review session, end to end: browser → /api/review → core deck rule → SRS rows.
 *
 * Spec:
 * - A learner with no words gets no card (the page then sends them to translate).
 * - A session never shows a word twice and ends once every word was shown; before,
 *   a practice-ahead card rated good stayed the weakest and came straight back forever.
 * - "To review" counts words, not language rows.
 * - Rating a practice-ahead word good keeps its "more often" star.
 */
import { languageRepository, vocabularyRepository } from "@polyglot/adapter-db";
import { describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness } from "../../test-helpers/integration/web-harness.js";

const DAY_MS = 24 * 60 * 60 * 1000;

interface ReviewBody {
  card: { entryId: number; ahead: boolean } | null;
  dueCount: number;
}

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

async function seedWord(userId: number, original: string, dueInDays: number, targets: string[] = ["ru"]) {
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: await langId("de"),
    inputType: "word",
    translations: await Promise.all(
      targets.map(async (code) => ({
        targetLangId: await langId(code),
        text: `${original}-${code}`,
        details: { synonyms: [], examples: [] },
      })),
    ),
  });
  for (const translation of entry.translations) {
    await vocabularyRepository.updateSrsState(translation.id, {
      easeFactor: 2.5,
      interval: 6,
      dueDate: new Date(Date.now() + dueInDays * DAY_MS),
      reviewCount: 2,
    });
  }
  return entry.id;
}

describe("web review session (integration)", () => {
  it("gives a learner with no words no card at all", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const response = await harness.as(userId).get("/api/review/next");

    // Assert
    expect(response.body).toEqual({ card: null, dueCount: 0, dictionary: null });
  });

  it("shows each word once and then ends, even when every word is practice ahead", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const first = await seedWord(userId, "Haus", 5);
    const second = await seedWord(userId, "Baum", 10);
    const browser = harness.as(userId);

    // Act
    const opening = (await browser.get("/api/review/next")).body as ReviewBody;
    const afterFirst = (
      await browser.post(`/api/review/${opening.card?.entryId}`, { rating: "good", seen: [opening.card?.entryId] })
    ).body as ReviewBody;
    const afterSecond = (
      await browser.post(`/api/review/${afterFirst.card?.entryId}`, {
        rating: "good",
        seen: [opening.card?.entryId, afterFirst.card?.entryId],
      })
    ).body as ReviewBody;

    // Assert
    expect(opening.card?.ahead).toBe(true);
    expect(new Set([opening.card?.entryId, afterFirst.card?.entryId])).toEqual(new Set([first, second]));
    expect(afterSecond.card).toBeNull();
    // A fresh round starts over.
    expect(((await browser.get("/api/review/next")).body as ReviewBody).card).not.toBeNull();
  });

  it("counts a word due in two languages as one word to review", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId(), { learningLangs: ["de", "en"] });
    await seedWord(userId, "Brücke", -1, ["ru", "en"]);

    // Act
    const body = (await harness.as(userId).get("/api/review/next")).body as ReviewBody;

    // Assert
    expect(body.dueCount).toBe(1);
    expect(body.card?.ahead).toBe(false);
  });

  it("keeps the 'more often' star when a practice-ahead word is rated good", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());
    const entryId = await seedWord(userId, "Schwer", 7);
    await vocabularyRepository.setDifficulty(entryId, userId, "hard");

    // Act
    const response = await harness.as(userId).post(`/api/review/${entryId}`, { rating: "easy", seen: [entryId] });

    // Assert
    expect(response.status).toBe(200);
    expect((await vocabularyRepository.findById(entryId))?.difficulty).toBe("hard");
  });

  it("refuses a malformed list of shown words", async () => {
    // Arrange
    const harness = await createWebHarness();
    const userId = await arrangeWebLearner(uniqueTelegramId());

    // Act
    const response = await harness.as(userId).get("/api/review/next?seen=1,abc");

    // Assert
    expect(response.status).toBe(400);
  });
});
