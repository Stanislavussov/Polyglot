/**
 * Practice-ahead cards — real-DB integration test (Task 85).
 *
 * When fewer cards are due than a Cards session holds, the deck is topped up with
 * not-yet-due rows, weakest first. The ordering is a SQL expression over two joined
 * tables, so only Postgres can prove it.
 */
import { describe, expect, it } from "vitest";
import { languageRepository } from "../repositories/language.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { vocabularyRepository } from "../repositories/vocabulary.repository.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const NOW = new Date("2026-02-10T09:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

async function freshUserId(): Promise<number> {
  const user = await userRepository.create({ telegramId: uniqueTelegramId(), username: "srs-ahead-test" });
  return user.id;
}

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}' to exist on the migrated branch`);
  return lang.id;
}

describe("vocabularyRepository.findAheadForSrs (integration)", () => {
  it("returns only not-yet-due live cards: hard entries first, then lowest ease, then soonest due", async () => {
    const userId = await freshUserId();
    const de = await langId("de");
    const ru = await langId("ru");

    const seed = async (original: string, easeFactor: number, dueInDays: number) => {
      const entry = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: de,
        inputType: "word",
        translations: [{ targetLangId: ru, text: `${original}-ru`, details: { synonyms: [], examples: [] } }],
      });
      await vocabularyRepository.updateSrsState(entry.translations[0]!.id, {
        easeFactor,
        interval: 6,
        dueDate: new Date(NOW.getTime() + dueInDays * DAY_MS),
        reviewCount: 2,
      });
      return entry.id;
    };

    await seed("Fällig", 1.3, -1);
    await seed("Leicht", 2.5, 3);
    await seed("Zäh", 1.8, 10);
    const hard = await seed("Schwer", 2.5, 20);
    await vocabularyRepository.setDifficulty(hard, userId, "hard");
    await seed("Zäh-bald", 1.8, 5);
    const removed = await seed("Weg", 1.3, 1);
    await vocabularyRepository.delete(removed, userId);

    const ahead = await vocabularyRepository.findAheadForSrs(userId, NOW, 10);

    expect(ahead.map((card) => card.original)).toEqual(["Schwer", "Zäh-bald", "Zäh", "Leicht"]);
    expect(await vocabularyRepository.findAheadForSrs(userId, NOW, 2)).toHaveLength(2);
  });
});

describe("review card queries skip unverified words (integration)", () => {
  it("never offers a word translated as written — due, ahead, or pinned by id", async () => {
    const userId = await freshUserId();
    const de = await langId("de");
    const ru = await langId("ru");
    const seed = async (original: string, unverified: boolean, dueInDays: number) => {
      const entry = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: de,
        inputType: "word",
        unverified,
        translations: [{ targetLangId: ru, text: `${original}-ru`, details: { synonyms: [], examples: [] } }],
      });
      await vocabularyRepository.updateSrsState(entry.translations[0]!.id, {
        easeFactor: 2.5,
        interval: 1,
        dueDate: new Date(NOW.getTime() + dueInDays * DAY_MS),
        reviewCount: 1,
      });
      return entry.id;
    };

    await seed("Echt", false, -1);
    const dueGuess = await seed("Blarg", true, -1);
    await seed("Später", false, 3);
    await seed("Florp", true, 3);

    expect((await vocabularyRepository.findDueForSrs(userId, NOW, 10)).map((card) => card.original)).toEqual(["Echt"]);
    expect(await vocabularyRepository.countDueForSrs(userId, NOW)).toBe(1);
    expect((await vocabularyRepository.findAheadForSrs(userId, NOW, 10)).map((card) => card.original)).toEqual([
      "Später",
    ]);
    expect(await vocabularyRepository.findEntrySrsCard(userId, dueGuess)).toBeNull();
  });
});

describe("vocabularyRepository.countDueForSrs (integration)", () => {
  it("counts due words, not language rows: a word due in two languages is one card", async () => {
    const userId = await freshUserId();
    const de = await langId("de");
    const ru = await langId("ru");
    const en = await langId("en");
    const due = new Date(NOW.getTime() - DAY_MS);

    const twoLangs = await vocabularyRepository.create(userId, {
      original: "Brücke",
      sourceLangId: de,
      inputType: "word",
      translations: [
        { targetLangId: ru, text: "мост", details: { synonyms: [], examples: [] } },
        { targetLangId: en, text: "bridge", details: { synonyms: [], examples: [] } },
      ],
    });
    const oneLang = await vocabularyRepository.create(userId, {
      original: "Haus",
      sourceLangId: de,
      inputType: "word",
      translations: [{ targetLangId: ru, text: "дом", details: { synonyms: [], examples: [] } }],
    });
    for (const translation of [...twoLangs.translations, ...oneLang.translations]) {
      await vocabularyRepository.updateSrsState(translation.id, {
        easeFactor: 2.5,
        interval: 1,
        dueDate: due,
        reviewCount: 1,
      });
    }

    expect(await vocabularyRepository.countDueForSrs(userId, NOW)).toBe(2);
  });
});
