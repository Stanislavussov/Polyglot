import type { DailyWord, DailyWordRow, DailyWordText, ShownDailyWord, WordOfDayRepository } from "@polyglot/core";
import { and, eq, isNotNull, lt, max, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { getDb } from "../connection.js";
import {
  dailyWords,
  languages,
  shownDailyWords,
  translationRequests,
  vocabularyEntries,
  vocabularyTranslations,
} from "../schema.js";

/** Longer than any prepared word: whole sentences sent to the translator are not worth reading here. */
const MAX_MET_LENGTH = 60;

export const wordOfDayRepository: WordOfDayRepository = {
  async listTexts(level: string, lang: string): Promise<DailyWordText[]> {
    const text = sql<string>`${dailyWords.texts} ->> ${lang}::text`;
    return getDb()
      .select({ id: dailyWords.id, position: dailyWords.position, text })
      .from(dailyWords)
      .where(and(eq(dailyWords.level, level), isNotNull(text)));
  },

  async findShown(userId: number, day: string): Promise<ShownDailyWord | null> {
    const rows = await getDb()
      .select({
        dailyWordId: shownDailyWords.dailyWordId,
        lang: shownDailyWords.lang,
        goalLevel: shownDailyWords.goalLevel,
      })
      .from(shownDailyWords)
      .where(and(eq(shownDailyWords.userId, userId), eq(shownDailyWords.day, day)))
      .limit(1);
    return rows[0] ?? null;
  },

  async listLastShown(userId: number, lang: string, day: string): Promise<{ dailyWordId: number; day: string }[]> {
    const rows = await getDb()
      .select({ dailyWordId: shownDailyWords.dailyWordId, day: max(shownDailyWords.day) })
      .from(shownDailyWords)
      .where(and(eq(shownDailyWords.userId, userId), eq(shownDailyWords.lang, lang), lt(shownDailyWords.day, day)))
      .groupBy(shownDailyWords.dailyWordId);
    return rows.flatMap((row) => (row.day === null ? [] : [{ dailyWordId: row.dailyWordId, day: row.day }]));
  },

  async markShown(userId: number, day: string, shown: ShownDailyWord): Promise<void> {
    await getDb()
      .insert(shownDailyWords)
      .values({ userId, day, ...shown })
      .onConflictDoUpdate({ target: [shownDailyWords.userId, shownDailyWords.day], set: shown });
  },

  async listMetTexts(userId: number, lang: string): Promise<string[]> {
    const db = getDb();
    const saved = db
      .select({ text: vocabularyEntries.original })
      .from(vocabularyEntries)
      .innerJoin(languages, eq(languages.id, vocabularyEntries.sourceLangId))
      .where(and(eq(vocabularyEntries.userId, userId), eq(languages.code, lang)));
    const translations = db
      .select({ text: vocabularyTranslations.text })
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyEntries.id, vocabularyTranslations.entryId))
      .innerJoin(languages, eq(languages.id, vocabularyTranslations.targetLangId))
      .where(and(eq(vocabularyEntries.userId, userId), eq(languages.code, lang)));
    const asked = db
      .select({ text: translationRequests.original })
      .from(translationRequests)
      .innerJoin(languages, eq(languages.id, translationRequests.sourceLangId))
      .where(
        and(
          eq(translationRequests.userId, userId),
          eq(languages.code, lang),
          sql`length(${translationRequests.original}) <= ${MAX_MET_LENGTH}`,
        ),
      );
    const rows = await unionAll(saved, translations, asked);
    return rows.map((row) => row.text);
  },

  async findById(id: number): Promise<DailyWord | null> {
    const rows = await getDb().select().from(dailyWords).where(eq(dailyWords.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async putAll(rows: readonly DailyWordRow[]): Promise<number> {
    const written = await getDb()
      .insert(dailyWords)
      .values([...rows])
      .onConflictDoUpdate({
        target: [dailyWords.level, dailyWords.position],
        set: {
          texts: sql`excluded.texts`,
          meanings: sql`excluded.meanings`,
          examples: sql`excluded.examples`,
        },
        setWhere: sql`(${dailyWords.texts}, ${dailyWords.meanings}, ${dailyWords.examples}) is distinct from (excluded.texts, excluded.meanings, excluded.examples)`,
      })
      .returning({ id: dailyWords.id });
    return written.length;
  },
};
