/**
 * The word above the translate box, end to end: seeded table → /api/word-of-day → dictionary.
 *
 * Spec:
 * - The learner gets a word of their level with its translation, meaning and example, and the same one when asked again.
 * - Saving puts the prepared card into the dictionary once and asks the AI for nothing, and the word then comes back as saved.
 * - Seeding again changes nothing; a corrected word is rewritten in place.
 * - A language the learner does not study, an unknown id and a visitor with no session get nothing.
 */
import { userRepository, vocabularyRepository, wordOfDayRepository } from "@polyglot/adapter-db";
import { dailyWordRows } from "@polyglot/core";
import { beforeAll, describe, expect, it } from "vitest";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";
import { arrangeWebLearner, createWebHarness, type WebResponse } from "../../test-helpers/integration/web-harness.js";

interface Today {
  id: number;
  lang: string;
  text: string;
  translations: { lang: string; text: string }[];
  meaning: string;
  example: { target: string; native: string };
  entryId: number | null;
}
const todayOf = (response: WebResponse) => (response.body as { word: Today | null }).word;

describe("word of the day (integration)", () => {
  beforeAll(async () => {
    await wordOfDayRepository.putAll(dailyWordRows());
  });

  // @business A learner meets one new word a day at their level and can keep it.
  it("shows a word of the learner's level and keeps it in the dictionary once", async () => {
    const asked: string[] = [];
    const harness = await createWebHarness((base) => ({
      ai: {
        ...base.ai,
        generateObject: async () => {
          asked.push("generateObject");
          throw new Error("A prepared word must not ask the AI");
        },
      },
    }));
    const userId = await arrangeWebLearner(uniqueTelegramId());
    await userRepository.setLanguageLevel(userId, "de", "C1");
    const browser = harness.as(userId);

    const today = todayOf(await browser.get("/api/word-of-day"));
    const row = dailyWordRows().find((candidate) => candidate.level === "C1" && candidate.texts.de === today?.text);
    expect(today).toMatchObject({
      lang: "de",
      translations: [{ lang: "ru", text: row?.texts.ru }],
      meaning: row?.meanings.ru,
      example: { target: row?.examples.de, native: row?.examples.ru },
      entryId: null,
    });

    const saved = await browser.post(`/api/word-of-day/${today?.id}/save`, { language: "de" });
    expect(saved.status).toBe(200);
    const { entryId } = saved.body as { entryId: number };
    expect(await vocabularyRepository.findById(entryId)).toMatchObject({
      userId,
      original: today?.text,
      nativeMeaning: row?.texts.ru,
      sourceUsage: {
        explanation: row?.meanings.ru,
        examples: [{ target: row?.examples.de, native: row?.examples.ru }],
      },
    });
    expect(asked).toEqual([]);
    expect((await browser.post(`/api/word-of-day/${today?.id}/save`, { language: "de" })).body).toEqual({ entryId });
    expect(todayOf(await browser.get("/api/word-of-day"))).toMatchObject({ id: today?.id, entryId });
  });

  it("writes nothing on a second seed and corrects a changed word in place", async () => {
    const rows = dailyWordRows();
    expect(await wordOfDayRepository.putAll(rows)).toBe(0);

    const first = rows[0];
    if (!first) throw new Error("Expected prepared words");
    const before = await wordOfDayRepository.findByTurn(first.level, first.position);
    expect(await wordOfDayRepository.putAll([{ ...first, texts: { ...first.texts, ru: "сестрица" } }])).toBe(1);
    expect(await wordOfDayRepository.findById(before?.id ?? 0)).toMatchObject({ texts: { ru: "сестрица" } });
    expect(await wordOfDayRepository.putAll(rows)).toBe(1);
  });

  it("refuses a language not studied, an unknown word and a visitor with no session", async () => {
    const harness = await createWebHarness();
    const browser = harness.as(await arrangeWebLearner(uniqueTelegramId()));
    const today = todayOf(await browser.get("/api/word-of-day"));

    expect((await browser.post(`/api/word-of-day/${today?.id}/save`, { language: "fr" })).status).toBe(404);
    expect((await browser.post("/api/word-of-day/2000000000/save", { language: "de" })).status).toBe(404);
    expect((await browser.get("/api/word-of-day/abc/audio?language=de")).status).toBe(404);
    expect((await harness.anonymous().get("/api/word-of-day")).status).toBe(401);
  });
});
