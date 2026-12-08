/**
 * Word stages on the Progress screen — real-DB integration test
 * (@docs/tasks/progress-word-stages.md). The grouping is a nested aggregate over a left
 * join, so only Postgres can prove the counts add up to the dictionary.
 */
import { wordStageCounts } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { languageRepository } from "../repositories/language.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { vocabularyRepository } from "../repositories/vocabulary.repository.js";
import { uniqueTelegramId } from "../test-helpers/integration/id-factory.js";

async function langId(code: string): Promise<number> {
  const lang = await languageRepository.findByCode(code);
  if (!lang) throw new Error(`Expected seeded language '${code}' to exist on the migrated branch`);
  return lang.id;
}

describe("vocabularyRepository.countEntriesBySrsLevel (integration)", () => {
  // @business A learner sees every saved word on exactly one stage, judged by its strongest language.
  it("puts each active word on one stage by its strongest language, and the stages add up to the dictionary", async () => {
    const userId = (await userRepository.create({ telegramId: uniqueTelegramId(), username: "word-stages" })).id;
    const de = await langId("de");
    const ru = await langId("ru");
    const en = await langId("en");

    const seed = async (original: string, rows: Array<{ interval: number; reviewCount: number } | null>) => {
      const targets = [ru, en];
      const entry = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: de,
        inputType: "word",
        translations: rows.map((_, index) => ({
          targetLangId: targets[index] ?? ru,
          text: `${original}-${index}`,
          details: { synonyms: [], examples: [] },
        })),
      });
      for (const [index, state] of rows.entries()) {
        const translation = entry.translations[index];
        if (!state || !translation) continue;
        await vocabularyRepository.updateSrsState(translation.id, {
          easeFactor: 2.5,
          dueDate: new Date("2026-12-20T00:00:00Z"),
          ...state,
        });
      }
      return entry.id;
    };

    await seed("Neu", [null]);
    await seed("Gelernt", [{ interval: 1, reviewCount: 1 }]);
    await seed("Bekannt", [
      { interval: 1, reviewCount: 1 },
      { interval: 6, reviewCount: 2 },
    ]);
    await seed("Fest", [{ interval: 38, reviewCount: 4 }]);
    const removed = await seed("Weg", [{ interval: 38, reviewCount: 4 }]);
    await vocabularyRepository.delete(removed, userId);

    const counts = wordStageCounts(await vocabularyRepository.countEntriesBySrsLevel(userId));

    expect(counts).toEqual({ new: 1, learning: 1, known: 1, mature: 1 });
    expect(counts.new + counts.learning + counts.known + counts.mature).toBe(
      await vocabularyRepository.countByUser(userId),
    );
  });
});
