/**
 * Words saved while a card had two notes hold the old warning in its own column. A reader sees one note for them too, on
 * every read path, and a freshly written note is never hidden behind the old one.
 */
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../connection.js";
import { languageRepository } from "../repositories/language.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { vocabularyRepository } from "../repositories/vocabulary.repository.js";
import { vocabularyTranslations } from "../schema.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

const LONG = "Обозначает высшее блаженство; встречается в поэтичной речи.";
const WARNING = "Звучит возвышенно и книжно.";
const FRESH = "Книжное слово; в разговоре скажут «so good».";
const details = { synonyms: [], examples: [] };

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}'`);
  return lang.id;
}

describe("one note on a saved translation", () => {
  let userId: number;
  let ru: number;
  let en: number;
  let entryId: number;

  const save = (usageNote: string) =>
    vocabularyRepository.create(userId, {
      original: "балдеж",
      sourceLangId: ru,
      inputType: "word",
      translations: [{ targetLangId: en, text: "bliss", usageNote, details }],
    });
  const setOldWarning = (connotationWarning: string) =>
    getDb()
      .update(vocabularyTranslations)
      .set({ connotationWarning })
      .where(and(eq(vocabularyTranslations.entryId, entryId), eq(vocabularyTranslations.targetLangId, en)));
  const shown = async () => (await vocabularyRepository.findById(entryId))?.translations[0]?.usageNote;

  beforeEach(async () => {
    [ru, en] = await Promise.all([langId("ru"), langId("en")]);
    userId = (await userRepository.create({ telegramId: uniqueTelegramId(), username: "one-note-test" })).id;
    entryId = (await save(LONG)).id;
    await setOldWarning(WARNING);
  });

  it("shows the shorter old warning in place of both, wherever the word is read", async () => {
    const [byUser] = await vocabularyRepository.findByUser(userId);
    const [row] = (await vocabularyRepository.findById(entryId))?.translations ?? [];
    const [card] = await vocabularyRepository.findDueForSrs(userId, new Date(Date.now() + 3 * 86_400_000), 10);

    expect(row?.usageNote).toBe(WARNING);
    expect(row).not.toHaveProperty("connotationWarning");
    expect(byUser?.translations[0]?.usageNote).toBe(WARNING);
    expect(card?.usageNote).toBe(WARNING);
  });

  it("keeps the usual note of a word that had no warning", async () => {
    await setOldWarning("");
    expect(await shown()).toBe(LONG);
  });

  it("shows a newly written note, not the old warning, after every kind of write", async () => {
    expect((await vocabularyRepository.updateTranslation(entryId, en, { usageNote: FRESH })).usageNote).toBe(FRESH);
    expect(await shown()).toBe(FRESH);

    await setOldWarning(WARNING);
    await vocabularyRepository.updateAllTranslations(entryId, [
      { targetLangId: en, text: "bliss", usageNote: FRESH, details },
    ]);
    expect(await shown()).toBe(FRESH);

    await setOldWarning(WARNING);
    await save(FRESH);
    expect(await shown()).toBe(FRESH);
  });

  it("leaves the note alone when something else on the translation changes", async () => {
    await vocabularyRepository.updateTranslation(entryId, en, { text: "ecstasy" });
    expect(await shown()).toBe(WARNING);
  });
});
