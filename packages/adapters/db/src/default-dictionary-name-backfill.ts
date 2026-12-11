/**
 * Main-dictionary name backfill: a main dictionary created before names followed the
 * learner's native language is still called "My Words". This gives it the name a new
 * learner with the same native language gets today.
 *
 * It renames only a row the learner never named themselves — renaming the main
 * dictionary shipped together with this, so a row untouched since creation, or last
 * touched before RENAME_SHIPPED_AT, still carries the name we gave it. A learner who
 * later picks "My Words" on purpose keeps it on every later deploy. A row whose target
 * name another of the learner's dictionaries already holds is left alone, as the
 * rename rule would refuse it.
 *
 * Re-runs are no-ops in the data: a renamed row no longer matches "My Words".
 * Remove this file, `backfill-default-dictionary-names.cli.ts` and its `deploy.yml`
 * step on 2027-03-01 or one week after the first master deploy that carried it,
 * whichever is later.
 */
import { defaultDictionaryName, getSupportedLangs } from "@polyglot/core";
import { and, eq, inArray, lt, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "./connection.js";
import { userLanguageSettings, vocabularyDictionaries } from "./schema.js";

// Before this instant nobody could rename a main dictionary: only an icon change
// could have moved updated_at, and that says nothing about the name.
const RENAME_SHIPPED_AT = new Date("2026-12-11T00:00:00.000Z");

export interface DefaultDictionaryNameBackfillResult {
  renamed: number;
}

export async function runDefaultDictionaryNameBackfill(
  options: { userIds?: number[] } = {},
): Promise<DefaultDictionaryNameBackfillResult> {
  const db = getDb();
  const legacyName = defaultDictionaryName("en");
  const other = alias(vocabularyDictionaries, "other_dictionary");
  let renamed = 0;

  for (const lang of getSupportedLangs()) {
    const target = defaultDictionaryName(lang);
    if (target === legacyName) continue;

    const learners = db
      .select({ userId: userLanguageSettings.userId })
      .from(userLanguageSettings)
      .where(eq(userLanguageSettings.nativeLang, lang));
    const rows = await db
      .update(vocabularyDictionaries)
      .set({ name: target })
      .where(
        and(
          eq(vocabularyDictionaries.isDefault, true),
          eq(vocabularyDictionaries.name, legacyName),
          or(
            eq(vocabularyDictionaries.updatedAt, vocabularyDictionaries.createdAt),
            lt(vocabularyDictionaries.updatedAt, RENAME_SHIPPED_AT),
          ),
          inArray(vocabularyDictionaries.userId, learners),
          options.userIds ? inArray(vocabularyDictionaries.userId, options.userIds) : undefined,
          // Spelled out: inside UPDATE, drizzle may not qualify the outer column, and an
          // unqualified user_id would bind to the alias and make the check always true.
          notExists(
            db
              .select({ one: sql`1` })
              .from(other)
              .where(
                and(
                  sql`${other.userId} = "vocabulary_dictionaries"."user_id"`,
                  sql`lower(${other.name}) = lower(${target})`,
                ),
              ),
          ),
        ),
      )
      .returning({ id: vocabularyDictionaries.id });
    renamed += rows.length;
  }
  return { renamed };
}
