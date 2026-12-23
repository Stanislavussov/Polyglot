import type { QuickTranslationEntry, QuickTranslationRepository } from "@polyglot/core";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../connection.js";
import { quickTranslations } from "../schema.js";

export const quickTranslationRepository: QuickTranslationRepository = {
  async find(
    text: string,
    sourceLang: string,
    targetLangs: readonly string[],
    contextKey: string,
  ): Promise<QuickTranslationEntry[]> {
    if (targetLangs.length === 0) return [];
    return getDb()
      .select({
        lang: quickTranslations.targetLang,
        text: quickTranslations.translation,
        synonyms: quickTranslations.synonyms,
      })
      .from(quickTranslations)
      .where(
        and(
          eq(quickTranslations.text, text),
          eq(quickTranslations.sourceLang, sourceLang),
          eq(quickTranslations.contextKey, contextKey),
          inArray(quickTranslations.targetLang, [...targetLangs]),
        ),
      );
  },

  async save(
    text: string,
    sourceLang: string,
    entries: readonly QuickTranslationEntry[],
    contextKey: string,
  ): Promise<void> {
    if (entries.length === 0) return;
    await getDb()
      .insert(quickTranslations)
      .values(
        entries.map((entry) => ({
          text,
          sourceLang,
          targetLang: entry.lang,
          translation: entry.text,
          synonyms: entry.synonyms,
          contextKey,
        })),
      )
      .onConflictDoNothing();
  },
};
