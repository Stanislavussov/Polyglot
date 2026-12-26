import type {
  CreateVocabularyInput,
  DayWordCounts,
  DictionaryFilters,
  DictionaryListOptions,
  DictionaryListSort,
  EntrySrsLevel,
  EntrySrsRow,
  SourceUsage,
  SrsDueVocabularyCard,
  StudiedWords,
  UpdateSrsStateInput,
  UpdateTranslationData,
  VocabDifficulty,
  VocabTranslationDetails,
  VocabularyEntry,
  VocabularyEntryWithTranslations,
  VocabularySource,
  VocabularyTranslation,
} from "@polyglot/core";
import { MATURE_INTERVAL_DAYS } from "@polyglot/core";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  exists,
  getTableColumns,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  min,
  ne,
  not,
  notExists,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { getDb } from "../connection.js";
import { escapeLikePattern } from "../like-escape.js";
import {
  languages,
  userLanguageSettings,
  vocabularyDictionaryEntries,
  vocabularyEntries,
  vocabularyTranslations,
  wordReviewLog,
} from "../schema.js";

export type {
  CreateVocabularyInput,
  DictionaryFilters,
  DictionaryListOptions,
  DictionaryListSort,
  EntrySrsLevel,
  EntrySrsRow,
  SourceUsage,
  SrsDueVocabularyCard,
  UpdateSrsStateInput,
  UpdateTranslationData,
  VocabDifficulty,
  VocabTranslationDetails,
  VocabularyEntry,
  VocabularyEntryWithTranslations,
  VocabularySource,
  VocabularyTranslation,
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * The one note a translation shows. Words saved while a card had two notes keep the old warning in its own column: it is
 * the shorter of the two and names the risk, so it wins. Every write of a new note clears it.
 */
const shownNote = sql<
  string | null
>`coalesce(nullif(${vocabularyTranslations.connotationWarning}, ''), ${vocabularyTranslations.usageNote})`;

/** A translation row as the ports know it: with one note, never the old column beside it. */
const { connotationWarning: _oldWarning, ...storedColumns } = getTableColumns(vocabularyTranslations);
const translationColumns = { ...storedColumns, usageNote: shownNote };

/**
 * Groups flat translation rows by entryId and attaches them to entries.
 *
 * Row order here is whatever the select returned. Every translation select now
 * carries an explicit `ORDER BY target_lang_id` — not because that is the order
 * users should see (it is not; display order follows the user's own language
 * order and is applied at render time), but because without it Postgres is free
 * to return rows in plan-dependent order, which shifts whenever a tuple is
 * rewritten. `updateSrsState` writes the indexed `srs_due_date` column, so it is
 * not HOT-eligible and relocates the row — meaning a card's translation order
 * drifted after every review. An explicit order makes reads reproducible.
 */
function assembleEntriesWithTranslations(
  entries: VocabularyEntry[],
  translations: VocabularyTranslation[],
): VocabularyEntryWithTranslations[] {
  const translationsByEntry = new Map<number, VocabularyTranslation[]>();
  for (const t of translations) {
    const list = translationsByEntry.get(t.entryId) ?? [];
    list.push(t);
    translationsByEntry.set(t.entryId, list);
  }
  return entries.map((entry) => ({
    ...entry,
    translations: translationsByEntry.get(entry.id) ?? [],
  }));
}

function tomorrow(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date;
}

/**
 * Case-insensitive substring filter on the original term or any live translation,
 * or undefined when no query. Translations are matched through EXISTS rather than
 * a join so a word with several matching languages is still one row per page slot.
 */
function entrySearchFilter(search?: string): SQL | undefined {
  const trimmed = search?.trim();
  if (!trimmed) return undefined;
  const pattern = `%${escapeLikePattern(trimmed)}%`;
  return or(
    ilike(vocabularyEntries.original, pattern),
    exists(
      getDb()
        .select({ one: sql`1` })
        .from(vocabularyTranslations)
        .where(
          and(
            eq(vocabularyTranslations.entryId, vocabularyEntries.id),
            eq(vocabularyTranslations.isActive, true),
            ilike(vocabularyTranslations.text, pattern),
          ),
        ),
    ),
  );
}

/** A live translation row of the outer entry matching `condition`. */
function liveTranslationWhere(condition: SQL | undefined) {
  return exists(
    getDb()
      .select({ one: sql`1` })
      .from(vocabularyTranslations)
      .where(
        and(
          eq(vocabularyTranslations.entryId, vocabularyEntries.id),
          eq(vocabularyTranslations.isActive, true),
          condition,
        ),
      ),
  );
}

/** The browse-list filters (language, type, grade, review state) as one AND-ed clause; undefined = none. */
function entryFilters(filters: DictionaryFilters | undefined, now: Date = new Date()): SQL | undefined {
  if (!filters) return undefined;
  const { langId, inputType, difficulty, review, notInDictionaryId } = filters;
  return and(
    langId === undefined ? undefined : eq(vocabularyEntries.sourceLangId, langId),
    inputType === undefined ? undefined : eq(vocabularyEntries.inputType, inputType),
    difficulty === undefined
      ? undefined
      : difficulty === "normal"
        ? or(eq(vocabularyEntries.difficulty, "normal"), isNull(vocabularyEntries.difficulty))
        : eq(vocabularyEntries.difficulty, difficulty),
    review === "due" ? liveTranslationWhere(lte(vocabularyTranslations.srsDueDate, now)) : undefined,
    review === "new" ? not(liveTranslationWhere(gt(vocabularyTranslations.srsReviewCount, 0))) : undefined,
    review === "learned"
      ? and(
          liveTranslationWhere(undefined),
          not(liveTranslationWhere(lt(vocabularyTranslations.srsInterval, MATURE_INTERVAL_DAYS))),
        )
      : undefined,
    notInDictionaryId === undefined
      ? undefined
      : notInArray(
          vocabularyEntries.id,
          getDb()
            .select({ id: vocabularyDictionaryEntries.entryId })
            .from(vocabularyDictionaryEntries)
            .where(eq(vocabularyDictionaryEntries.dictionaryId, notInDictionaryId)),
        ),
  );
}

/**
 * Resolve the ORDER BY clause for the dictionary browse list. Callers add the id as a
 * tiebreaker: equal originals (one word saved from two source languages) would otherwise
 * have a plan-dependent order, and OFFSET paging could repeat or skip one of them.
 */
function dictionaryListOrder(sort: DictionaryListSort | undefined): SQL {
  return sort === "alpha" ? asc(vocabularyEntries.original) : desc(vocabularyEntries.createdAt);
}

/** The user's live translation rows, on a `vocabulary_translations ⋈ vocabulary_entries` join. */
function liveTranslationsOf(userId: number): SQL | undefined {
  return and(
    eq(vocabularyEntries.userId, userId),
    eq(vocabularyEntries.isActive, true),
    eq(vocabularyTranslations.isActive, true),
    // A row in the entry's own language is a same-language paraphrase the model
    // once produced (see `repair-self-language-translations.cli.ts`); as a review
    // card it asks the learner to recall the word from itself.
    ne(vocabularyTranslations.targetLangId, vocabularyEntries.sourceLangId),
  );
}

/**
 * The live rows a review may offer. An unverified word was translated as written for an
 * unrecognized input (Task 70); drilling it would teach a guess. A rating still reaches
 * such a row through `liveTranslationsOf`, so a card already dealt stays ratable.
 */
function reviewableTranslationsOf(userId: number, dictionaryId?: number): SQL | undefined {
  return and(
    liveTranslationsOf(userId),
    eq(vocabularyEntries.unverified, false),
    dictionaryId === undefined
      ? undefined
      : inArray(
          vocabularyEntries.id,
          getDb()
            .select({ id: vocabularyDictionaryEntries.entryId })
            .from(vocabularyDictionaryEntries)
            .where(eq(vocabularyDictionaryEntries.dictionaryId, dictionaryId)),
        ),
  );
}

/** Shared by `findDueForSrs` and its COUNT twin so the two can never drift apart. */
function dueForSrsFilter(userId: number, now: Date, dictionaryId?: number): SQL | undefined {
  return and(
    reviewableTranslationsOf(userId, dictionaryId),
    or(isNull(vocabularyTranslations.srsDueDate), lte(vocabularyTranslations.srsDueDate, now)),
  );
}

/**
 * An answer that shows the word is known. Rows older than the grades have none, and were given to words already met;
 * a description the monster did not understand has none either, and shows nothing.
 */
const isRecall = or(
  ne(wordReviewLog.rating, "again"),
  and(isNull(wordReviewLog.rating), ne(wordReviewLog.sessionType, "explain")),
);

/** A description the monster did not guess is no answer: the word stays due, and counted here it would stand in the day twice. */
const isAnswer = or(isNotNull(wordReviewLog.rating), ne(wordReviewLog.sessionType, "explain"));

/** Without an answer that shows the word is known, up to `before` when it is given. */
function neverRecalled(before?: Date): SQL {
  return notExists(
    getDb()
      .select({ one: sql`1` })
      .from(wordReviewLog)
      .where(
        and(
          eq(wordReviewLog.entryId, vocabularyEntries.id),
          isRecall,
          before ? lt(wordReviewLog.reviewedAt, before) : undefined,
        ),
      ),
  );
}

/** The port's rule for which words are of a language (`countAddedBetween`). Without `lang`, no filter. */
function ofLanguage(userId: number, lang: string | undefined): SQL | undefined {
  if (lang === undefined) return undefined;
  const learnt = getDb().select({ id: languages.id }).from(languages).where(eq(languages.code, lang));
  const native = getDb()
    .select({ id: languages.id })
    .from(userLanguageSettings)
    .innerJoin(languages, eq(languages.code, userLanguageSettings.nativeLang))
    .where(eq(userLanguageSettings.userId, userId));
  return or(
    inArray(vocabularyEntries.sourceLangId, learnt),
    and(
      inArray(vocabularyEntries.sourceLangId, native),
      liveTranslationWhere(inArray(vocabularyTranslations.targetLangId, learnt)),
    ),
  );
}

/** One review card per translation row — the shape both the due and the practice-ahead query return. */
const srsCardColumns = {
  translationId: vocabularyTranslations.id,
  entryId: vocabularyEntries.id,
  original: vocabularyEntries.original,
  sourceLangId: vocabularyEntries.sourceLangId,
  targetLangId: vocabularyTranslations.targetLangId,
  inputType: vocabularyEntries.inputType,
  emoji: vocabularyEntries.emoji,
  nativeMeaning: vocabularyEntries.nativeMeaning,
  sourceUsage: vocabularyEntries.sourceUsage,
  text: vocabularyTranslations.text,
  expressionType: vocabularyTranslations.expressionType,
  equivalentNote: vocabularyTranslations.equivalentNote,
  usageNote: shownNote,
  details: vocabularyTranslations.details,
  difficulty: vocabularyEntries.difficulty,
  srsEaseFactor: vocabularyTranslations.srsEaseFactor,
  srsInterval: vocabularyTranslations.srsInterval,
  srsDueDate: vocabularyTranslations.srsDueDate,
  srsReviewCount: vocabularyTranslations.srsReviewCount,
};

function dueCards(where: SQL | undefined, limit: number): Promise<SrsDueVocabularyCard[]> {
  return (
    getDb()
      .select(srsCardColumns)
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(where)
      // Languages saved together share both times: without the id Postgres returns them in any order.
      .orderBy(
        asc(vocabularyTranslations.srsDueDate),
        asc(vocabularyTranslations.createdAt),
        asc(vocabularyTranslations.id),
      )
      .limit(limit)
  );
}

/* ------------------------------------------------------------------ */
/*  Repository                                                         */
/* ------------------------------------------------------------------ */

export const vocabularyRepository = {
  /**
   * Create a vocabulary entry with all its translations.
   * Uses a transaction to ensure atomicity.
   *
   * Saving the same (userId, original, sourceLangId) that was previously
   * soft-deleted **reactivates** the existing row instead of failing on the
   * unique index: the entry (and each conflicting translation) is updated in
   * place with the new content and flipped back to active. This is done with a
   * race-safe `ON CONFLICT DO UPDATE` on the existing unique keys — no
   * check-then-insert window — so a re-save after delete never raises 23505
   * (C2/E1). Translation SRS columns are intentionally left untouched so the
   * card's review history survives reactivation.
   */
  async create(userId: number, input: CreateVocabularyInput): Promise<VocabularyEntryWithTranslations> {
    const db = getDb();
    return db.transaction(async (tx) => {
      const [entry] = await tx
        .insert(vocabularyEntries)
        .values({
          userId,
          original: input.original,
          sourceLangId: input.sourceLangId,
          inputType: input.inputType,
          emoji: input.emoji,
          nativeMeaning: input.nativeMeaning,
          sourceUsage: input.sourceUsage,
          source: input.source ?? null,
          unverified: input.unverified ?? false,
        })
        .onConflictDoUpdate({
          target: [vocabularyEntries.userId, vocabularyEntries.original, vocabularyEntries.sourceLangId],
          set: {
            inputType: input.inputType,
            emoji: input.emoji ?? null,
            nativeMeaning: input.nativeMeaning ?? null,
            sourceUsage: input.sourceUsage ?? null,
            source: input.source ?? null,
            unverified: input.unverified ?? false,
            isActive: true,
            updatedAt: new Date(),
          },
        })
        .returning();

      let translations: VocabularyTranslation[] = [];
      if (input.translations.length > 0) {
        translations = await tx
          .insert(vocabularyTranslations)
          .values(
            input.translations.map((t) => ({
              entryId: entry!.id,
              targetLangId: t.targetLangId,
              text: t.text,
              expressionType: t.expressionType,
              equivalentNote: t.equivalentNote,
              usageNote: t.usageNote,
              details: t.details,
              srsDueDate: tomorrow(),
            })),
          )
          .onConflictDoUpdate({
            target: [vocabularyTranslations.entryId, vocabularyTranslations.targetLangId],
            set: {
              // Refresh the content from the row we tried to insert (per-row
              // values via EXCLUDED), reactivate, but keep the SRS columns so
              // review progress is preserved across a delete + re-save.
              text: sql`excluded.text`,
              expressionType: sql`excluded.expression_type`,
              equivalentNote: sql`excluded.equivalent_note`,
              usageNote: sql`excluded.usage_note`,
              connotationWarning: null,
              details: sql`excluded.details`,
              isActive: true,
              updatedAt: new Date(),
            },
          })
          .returning(translationColumns);
      }

      return { ...entry!, translations };
    });
  },

  /**
   * Find a vocabulary entry by (userId, original, sourceLangId) — duplicate detection.
   * Returns the entry with all its translations, or null if not found.
   */
  async findByOriginalAndSource(
    userId: number,
    original: string,
    sourceLangId: number,
  ): Promise<VocabularyEntryWithTranslations | null> {
    const db = getDb();
    const entries = await db
      .select()
      .from(vocabularyEntries)
      .where(
        and(
          eq(vocabularyEntries.userId, userId),
          eq(vocabularyEntries.original, original),
          eq(vocabularyEntries.sourceLangId, sourceLangId),
          eq(vocabularyEntries.isActive, true),
        ),
      )
      .limit(1);

    if (entries.length === 0) return null;

    const entry = entries[0]!;
    const translations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(and(eq(vocabularyTranslations.entryId, entry.id), eq(vocabularyTranslations.isActive, true)))
      .orderBy(asc(vocabularyTranslations.targetLangId));

    return { ...entry, translations };
  },

  /**
   * List the `original` strings of a user's active vocabulary entries in a given
   * source language. Lightweight (no translations) — used to exclude already-saved
   * words from video-vocabulary extraction so they are never regenerated.
   */
  async findOriginalsByUserAndSource(userId: number, sourceLangId: number): Promise<string[]> {
    const db = getDb();
    const rows = await db
      .select({ original: vocabularyEntries.original })
      .from(vocabularyEntries)
      .where(
        and(
          eq(vocabularyEntries.userId, userId),
          eq(vocabularyEntries.sourceLangId, sourceLangId),
          eq(vocabularyEntries.isActive, true),
        ),
      );
    return rows.map((r) => r.original);
  },

  /**
   * Find all active vocabulary entries for a user with their active translations.
   * Ordered by createdAt DESC.
   */
  async findByUser(userId: number): Promise<VocabularyEntryWithTranslations[]> {
    const db = getDb();
    const entries = await db
      .select()
      .from(vocabularyEntries)
      .where(and(eq(vocabularyEntries.userId, userId), eq(vocabularyEntries.isActive, true)))
      .orderBy(desc(vocabularyEntries.createdAt));

    if (entries.length === 0) return [];

    const entryIds = entries.map((e) => e.id);
    const translations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(and(inArray(vocabularyTranslations.entryId, entryIds), eq(vocabularyTranslations.isActive, true)))
      .orderBy(asc(vocabularyTranslations.targetLangId));

    return assembleEntriesWithTranslations(entries, translations);
  },

  /**
   * Find a single vocabulary entry by ID with all its translations.
   */
  async findById(entryId: number): Promise<VocabularyEntryWithTranslations | null> {
    const db = getDb();
    const entries = await db.select().from(vocabularyEntries).where(eq(vocabularyEntries.id, entryId)).limit(1);

    if (entries.length === 0) return null;

    const entry = entries[0]!;
    const translations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(eq(vocabularyTranslations.entryId, entry.id))
      .orderBy(asc(vocabularyTranslations.targetLangId));

    return { ...entry, translations };
  },

  /**
   * Search vocabulary entries by original text (case-insensitive).
   */
  async search(userId: number, query: string): Promise<VocabularyEntryWithTranslations[]> {
    const db = getDb();
    const entries = await db
      .select()
      .from(vocabularyEntries)
      .where(
        and(
          eq(vocabularyEntries.userId, userId),
          eq(vocabularyEntries.isActive, true),
          ilike(vocabularyEntries.original, `%${escapeLikePattern(query)}%`),
        ),
      )
      .orderBy(desc(vocabularyEntries.createdAt));

    if (entries.length === 0) return [];

    const entryIds = entries.map((e) => e.id);
    const translations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(and(inArray(vocabularyTranslations.entryId, entryIds), eq(vocabularyTranslations.isActive, true)))
      .orderBy(asc(vocabularyTranslations.targetLangId));

    return assembleEntriesWithTranslations(entries, translations);
  },

  /**
   * Find entries that have a translation for a specific target language.
   * Returns only the matching translation (not all languages).
   */
  async findByUserAndLang(userId: number, targetLangId: number): Promise<VocabularyEntryWithTranslations[]> {
    const db = getDb();

    // Find translations for this target language
    const matchingTranslations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(and(eq(vocabularyTranslations.targetLangId, targetLangId), eq(vocabularyTranslations.isActive, true)));

    if (matchingTranslations.length === 0) return [];

    const entryIds = [...new Set(matchingTranslations.map((t) => t.entryId))];

    const entries = await db
      .select()
      .from(vocabularyEntries)
      .where(
        and(
          eq(vocabularyEntries.userId, userId),
          eq(vocabularyEntries.isActive, true),
          inArray(vocabularyEntries.id, entryIds),
        ),
      )
      .orderBy(desc(vocabularyEntries.createdAt));

    // Only include the matching translations (not all languages)
    return assembleEntriesWithTranslations(entries, matchingTranslations);
  },

  /** Update entry-level fields (emoji, nativeMeaning, sourceUsage, source, etymology). */
  async updateEntry(
    entryId: number,
    data: {
      emoji?: string | null;
      nativeMeaning?: string | null;
      sourceUsage?: SourceUsage | null;
      source?: VocabularySource | null;
      etymology?: string | null;
    },
  ): Promise<void> {
    const db = getDb();
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (data.emoji !== undefined) set.emoji = data.emoji;
    if (data.nativeMeaning !== undefined) set.nativeMeaning = data.nativeMeaning;
    if (data.sourceUsage !== undefined) set.sourceUsage = data.sourceUsage;
    if (data.source !== undefined) set.source = data.source;
    if (data.etymology !== undefined) set.etymology = data.etymology;
    await db.update(vocabularyEntries).set(set).where(eq(vocabularyEntries.id, entryId));
  },

  /**
   * Update a single translation row (e.g. for single-language regen).
   * If no row exists for this entry+lang, inserts a new one.
   */
  async updateTranslation(
    entryId: number,
    targetLangId: number,
    data: UpdateTranslationData,
  ): Promise<VocabularyTranslation> {
    const db = getDb();

    // Try update first
    const updated = await db
      .update(vocabularyTranslations)
      .set({ ...data, ...(data.usageNote !== undefined && { connotationWarning: null }), updatedAt: new Date() })
      .where(and(eq(vocabularyTranslations.entryId, entryId), eq(vocabularyTranslations.targetLangId, targetLangId)))
      .returning(translationColumns);

    if (updated.length > 0) return updated[0]!;

    // If no row existed (upsert: insert new)
    const [inserted] = await db
      .insert(vocabularyTranslations)
      .values({
        entryId,
        targetLangId,
        text: data.text ?? "",
        expressionType: data.expressionType,
        equivalentNote: data.equivalentNote,
        usageNote: data.usageNote,
        details: data.details,
        srsDueDate: tomorrow(),
      })
      .returning(translationColumns);

    return inserted!;
  },

  /**
   * Replace all translations for an entry (for full card regen).
   *
   * Uses an upsert keyed on (entry_id, target_lang_id) that updates only the
   * content columns and leaves every SRS column untouched — so regenerating a
   * card no longer wipes the user's review progress (E8/T18). Translations for
   * languages no longer present are removed; their SRS state is moot. A newly
   * added language row starts fresh (srsDueDate = tomorrow).
   */
  async updateAllTranslations(
    entryId: number,
    translations: Array<{
      targetLangId: number;
      text: string;
      expressionType?: string;
      equivalentNote?: string;
      usageNote?: string;
      details: VocabTranslationDetails;
    }>,
  ): Promise<VocabularyTranslation[]> {
    const db = getDb();
    return db.transaction(async (tx) => {
      if (translations.length === 0) {
        await tx.delete(vocabularyTranslations).where(eq(vocabularyTranslations.entryId, entryId));
        return [];
      }

      const langIds = translations.map((t) => t.targetLangId);
      // Drop translations for languages that are no longer part of the card.
      await tx
        .delete(vocabularyTranslations)
        .where(
          and(eq(vocabularyTranslations.entryId, entryId), notInArray(vocabularyTranslations.targetLangId, langIds)),
        );

      // Upsert the current set, preserving SRS columns on conflict.
      return tx
        .insert(vocabularyTranslations)
        .values(
          translations.map((t) => ({
            entryId,
            targetLangId: t.targetLangId,
            text: t.text,
            expressionType: t.expressionType,
            equivalentNote: t.equivalentNote,
            usageNote: t.usageNote,
            details: t.details,
            srsDueDate: tomorrow(), // used only for brand-new rows
          })),
        )
        .onConflictDoUpdate({
          target: [vocabularyTranslations.entryId, vocabularyTranslations.targetLangId],
          set: {
            text: sql`excluded.text`,
            expressionType: sql`excluded.expression_type`,
            equivalentNote: sql`excluded.equivalent_note`,
            usageNote: sql`excluded.usage_note`,
            connotationWarning: null,
            details: sql`excluded.details`,
            updatedAt: new Date(),
          },
        })
        .returning(translationColumns);
    });
  },

  /**
   * Count active vocabulary entries for a user.
   * Returns 0 for users with no entries.
   */
  async countByUser(
    userId: number,
    dictionaryId?: number,
    search?: string,
    filters?: DictionaryFilters,
  ): Promise<number> {
    const db = getDb();
    const searchFilter = and(entrySearchFilter(search), entryFilters(filters));
    if (dictionaryId !== undefined) {
      const result = await db
        .select({ value: count() })
        .from(vocabularyEntries)
        .innerJoin(vocabularyDictionaryEntries, eq(vocabularyEntries.id, vocabularyDictionaryEntries.entryId))
        .where(
          and(
            eq(vocabularyEntries.userId, userId),
            eq(vocabularyEntries.isActive, true),
            eq(vocabularyDictionaryEntries.dictionaryId, dictionaryId),
            searchFilter,
          ),
        );

      return result[0]?.value ?? 0;
    }

    const result = await db
      .select({ value: count() })
      .from(vocabularyEntries)
      .where(and(eq(vocabularyEntries.userId, userId), eq(vocabularyEntries.isActive, true), searchFilter));

    return result[0]?.value ?? 0;
  },

  async countAddedBetween(userId: number, from: Date, to: Date, lang: string): Promise<number> {
    const { createdAt, isActive } = vocabularyEntries;
    const [row] = await getDb()
      .select({ value: count() })
      .from(vocabularyEntries)
      .where(
        and(
          eq(vocabularyEntries.userId, userId),
          eq(isActive, true),
          gte(createdAt, from),
          lt(createdAt, to),
          ofLanguage(userId, lang),
        ),
      );
    return row?.value ?? 0;
  },

  async findUnlearnt(userId: number, limit: number, lang?: string): Promise<SrsDueVocabularyCard[]> {
    return getDb()
      .select(srsCardColumns)
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(and(reviewableTranslationsOf(userId), neverRecalled(), ofLanguage(userId, lang)))
      .orderBy(desc(vocabularyEntries.createdAt), desc(vocabularyEntries.id), asc(vocabularyTranslations.id))
      .limit(limit);
  },

  async countForDay(
    userId: number,
    now: Date,
    { start, end }: { start: Date; end: Date },
    lang: string,
  ): Promise<DayWordCounts> {
    const inLanguage = ofLanguage(userId, lang);
    const words = (where: SQL | undefined) =>
      getDb()
        .select({ value: countDistinct(vocabularyTranslations.entryId) })
        .from(vocabularyTranslations)
        .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
        .where(and(where, inLanguage));
    const answered = (where: SQL | undefined) =>
      getDb()
        .select({ value: countDistinct(wordReviewLog.entryId) })
        .from(wordReviewLog)
        .innerJoin(vocabularyEntries, eq(wordReviewLog.entryId, vocabularyEntries.id))
        .where(
          and(
            eq(wordReviewLog.userId, userId),
            gte(wordReviewLog.reviewedAt, start),
            lt(wordReviewLog.reviewedAt, end),
            where,
            inLanguage,
          ),
        );
    // Words come due by the clock: those of yesterday evening would open a part of the day already done once more.
    const dueAtFirstAnswer = async () => {
      const [first] = await getDb()
        .select({ at: min(wordReviewLog.reviewedAt) })
        .from(wordReviewLog)
        .innerJoin(vocabularyEntries, eq(wordReviewLog.entryId, vocabularyEntries.id))
        .where(
          and(
            eq(wordReviewLog.userId, userId),
            gte(wordReviewLog.reviewedAt, start),
            lt(wordReviewLog.reviewedAt, end),
            isAnswer,
            inLanguage,
          ),
        );
      return words(and(dueForSrsFilter(userId, first?.at ?? now), not(neverRecalled())));
    };
    const [due, repeated, unlearnt, learnt] = await Promise.all([
      dueAtFirstAnswer(),
      answered(and(isAnswer, not(neverRecalled(start)))),
      words(and(reviewableTranslationsOf(userId), neverRecalled())),
      answered(and(isRecall, neverRecalled(start))),
    ]);
    return {
      due: due[0]?.value ?? 0,
      repeated: repeated[0]?.value ?? 0,
      unlearnt: unlearnt[0]?.value ?? 0,
      learnt: learnt[0]?.value ?? 0,
    };
  },

  async listStudied(userId: number, { start, end }: { start: Date; end: Date }, lang: string): Promise<StudiedWords> {
    const db = getDb();
    const inLanguage = ofLanguage(userId, lang);
    const { original: word, createdAt, isActive } = vocabularyEntries;
    const { entryId, reviewedAt } = wordReviewLog;
    const recalled = db
      .select({ entryId, since: min(reviewedAt).as("since") })
      .from(wordReviewLog)
      .where(and(eq(wordReviewLog.userId, userId), isRecall))
      .groupBy(entryId)
      .as("recalled");
    const [saved, answered] = await Promise.all([
      db
        .select({ word, at: createdAt })
        .from(vocabularyEntries)
        .where(
          and(
            eq(vocabularyEntries.userId, userId),
            eq(isActive, true),
            gte(createdAt, start),
            lt(createdAt, end),
            inLanguage,
          ),
        )
        .orderBy(asc(createdAt), asc(vocabularyEntries.id)),
      db
        .select({ word, at: reviewedAt, knownSince: recalled.since })
        .from(wordReviewLog)
        .innerJoin(vocabularyEntries, eq(entryId, vocabularyEntries.id))
        .leftJoin(recalled, eq(recalled.entryId, entryId))
        .where(and(eq(wordReviewLog.userId, userId), isAnswer, gte(reviewedAt, start), lt(reviewedAt, end), inLanguage))
        .orderBy(asc(reviewedAt), asc(wordReviewLog.id)),
    ]);
    return { saved, answered };
  },

  async findStudiedCards(
    userId: number,
    { start, end }: { start: Date; end: Date },
    lang: string,
  ): Promise<SrsDueVocabularyCard[]> {
    const { id, createdAt } = vocabularyEntries;
    const { entryId, reviewedAt } = wordReviewLog;
    const answered = getDb()
      .select({ id: entryId })
      .from(wordReviewLog)
      .where(and(eq(wordReviewLog.userId, userId), isAnswer, gte(reviewedAt, start), lt(reviewedAt, end)));
    return getDb()
      .selectDistinctOn([createdAt, id], srsCardColumns)
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, id))
      .where(
        and(
          reviewableTranslationsOf(userId),
          or(and(gte(createdAt, start), lt(createdAt, end)), inArray(id, answered)),
          ofLanguage(userId, lang),
        ),
      )
      .orderBy(asc(createdAt), asc(id), asc(vocabularyTranslations.id));
  },

  /**
   * Find SRS-due translation cards for a user.
   * SRS state is per translation row, so a single vocabulary entry can appear
   * once per due target language.
   */
  async findDueForSrs(
    userId: number,
    now: Date,
    limit: number,
    dictionaryId?: number,
  ): Promise<SrsDueVocabularyCard[]> {
    return dueCards(dueForSrsFilter(userId, now, dictionaryId), limit);
  },

  async findDueLearnt(userId: number, now: Date, limit: number, lang?: string): Promise<SrsDueVocabularyCard[]> {
    return dueCards(and(dueForSrsFilter(userId, now), not(neverRecalled()), ofLanguage(userId, lang)), limit);
  },

  async findAheadForSrs(
    userId: number,
    now: Date,
    limit: number,
    dictionaryId?: number,
  ): Promise<SrsDueVocabularyCard[]> {
    const db = getDb();
    const rows = await db
      .select(srsCardColumns)
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(and(reviewableTranslationsOf(userId, dictionaryId), gt(vocabularyTranslations.srsDueDate, now)))
      .orderBy(
        sql`case when ${vocabularyEntries.difficulty} = 'hard' then 0 else 1 end`,
        asc(vocabularyTranslations.srsEaseFactor),
        asc(vocabularyTranslations.srsDueDate),
        asc(vocabularyTranslations.createdAt),
        asc(vocabularyTranslations.id),
      )
      .limit(limit);

    return rows;
  },

  async countDueForSrs(userId: number, now: Date, dictionaryId?: number): Promise<number> {
    const db = getDb();
    // Per entry: one rating reschedules every language row, so a word due in three languages is one card.
    const result = await db
      .select({ value: countDistinct(vocabularyTranslations.entryId) })
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(dueForSrsFilter(userId, now, dictionaryId));

    return result[0]?.value ?? 0;
  },

  async countEntriesBySrsLevel(userId: number): Promise<EntrySrsLevel[]> {
    const db = getDb();
    // Left join: an entry with no live row is still a saved word, and the stage counts must
    // add up to the dictionary count the same screen shows beside them.
    const levels = db
      .select({
        interval: sql<number>`coalesce(max(${vocabularyTranslations.srsInterval}), 0)::int`.as("interval"),
        reviewed: sql<boolean>`coalesce(max(${vocabularyTranslations.srsReviewCount}), 0) > 0`.as("reviewed"),
      })
      .from(vocabularyEntries)
      .leftJoin(
        vocabularyTranslations,
        and(
          eq(vocabularyTranslations.entryId, vocabularyEntries.id),
          eq(vocabularyTranslations.isActive, true),
          ne(vocabularyTranslations.targetLangId, vocabularyEntries.sourceLangId),
        ),
      )
      .where(and(eq(vocabularyEntries.userId, userId), eq(vocabularyEntries.isActive, true)))
      .groupBy(vocabularyEntries.id)
      .as("levels");
    return db
      .select({ interval: levels.interval, reviewed: levels.reviewed, entries: count() })
      .from(levels)
      .groupBy(levels.interval, levels.reviewed);
  },

  async countMatureTranslations(userId: number, minInterval: number): Promise<number> {
    const db = getDb();
    const result = await db
      .select({ value: count() })
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(and(liveTranslationsOf(userId), gte(vocabularyTranslations.srsInterval, minInterval)));

    return result[0]?.value ?? 0;
  },

  /**
   * Every live translation row of one entry, owner-scoped on the same join the
   * due/ahead queries use — so a rating cannot reach a row `/review` would never
   * have shown (another user's, a soft-deleted one).
   */
  async findEntrySrsRows(userId: number, entryId: number): Promise<EntrySrsRow[]> {
    const db = getDb();
    return db
      .select({
        translationId: vocabularyTranslations.id,
        srsEaseFactor: vocabularyTranslations.srsEaseFactor,
        srsInterval: vocabularyTranslations.srsInterval,
        srsDueDate: vocabularyTranslations.srsDueDate,
        srsReviewCount: vocabularyTranslations.srsReviewCount,
      })
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(and(liveTranslationsOf(userId), eq(vocabularyTranslations.entryId, entryId)))
      .orderBy(asc(vocabularyTranslations.id));
  },

  async findEntrySrsCard(userId: number, entryId: number): Promise<SrsDueVocabularyCard | null> {
    const db = getDb();
    const [card] = await db
      .select(srsCardColumns)
      .from(vocabularyTranslations)
      .innerJoin(vocabularyEntries, eq(vocabularyTranslations.entryId, vocabularyEntries.id))
      .where(and(reviewableTranslationsOf(userId), eq(vocabularyTranslations.entryId, entryId)))
      // NULL (never reviewed) is due, so it must lead — plain ASC would sort it after a future date.
      .orderBy(
        sql`${vocabularyTranslations.srsDueDate} asc nulls first`,
        asc(vocabularyTranslations.createdAt),
        asc(vocabularyTranslations.id),
      )
      .limit(1);
    return card ?? null;
  },

  async updateSrsState(translationId: number, state: UpdateSrsStateInput): Promise<void> {
    const db = getDb();
    await db
      .update(vocabularyTranslations)
      .set({
        srsEaseFactor: state.easeFactor,
        srsInterval: state.interval,
        srsDueDate: state.dueDate,
        srsReviewCount: state.reviewCount,
        updatedAt: new Date(),
      })
      .where(eq(vocabularyTranslations.id, translationId));
  },

  /**
   * Find active vocabulary entries for a user with pagination.
   * Returns entries with their active translations, ordered by createdAt DESC.
   */
  async findByUserPaginated(
    userId: number,
    offset: number,
    limit: number,
    dictionaryId?: number,
    options?: DictionaryListOptions,
  ): Promise<VocabularyEntryWithTranslations[]> {
    const db = getDb();
    const order = dictionaryListOrder(options?.sort);
    const searchFilter = and(entrySearchFilter(options?.search), entryFilters(options));
    const entries =
      dictionaryId === undefined
        ? await db
            .select()
            .from(vocabularyEntries)
            .where(and(eq(vocabularyEntries.userId, userId), eq(vocabularyEntries.isActive, true), searchFilter))
            .orderBy(order, asc(vocabularyEntries.id))
            .limit(limit)
            .offset(offset)
        : await db
            .select({
              id: vocabularyEntries.id,
              userId: vocabularyEntries.userId,
              original: vocabularyEntries.original,
              sourceLangId: vocabularyEntries.sourceLangId,
              inputType: vocabularyEntries.inputType,
              emoji: vocabularyEntries.emoji,
              nativeMeaning: vocabularyEntries.nativeMeaning,
              sourceUsage: vocabularyEntries.sourceUsage,
              source: vocabularyEntries.source,
              etymology: vocabularyEntries.etymology,
              unverified: vocabularyEntries.unverified,
              difficulty: vocabularyEntries.difficulty,
              isActive: vocabularyEntries.isActive,
              createdAt: vocabularyEntries.createdAt,
              updatedAt: vocabularyEntries.updatedAt,
            })
            .from(vocabularyEntries)
            .innerJoin(vocabularyDictionaryEntries, eq(vocabularyEntries.id, vocabularyDictionaryEntries.entryId))
            .where(
              and(
                eq(vocabularyEntries.userId, userId),
                eq(vocabularyEntries.isActive, true),
                eq(vocabularyDictionaryEntries.dictionaryId, dictionaryId),
                searchFilter,
              ),
            )
            .orderBy(order, asc(vocabularyEntries.id))
            .limit(limit)
            .offset(offset);

    if (entries.length === 0) return [];

    const entryIds = entries.map((e) => e.id);
    const translations = await db
      .select(translationColumns)
      .from(vocabularyTranslations)
      .where(and(inArray(vocabularyTranslations.entryId, entryIds), eq(vocabularyTranslations.isActive, true)))
      .orderBy(asc(vocabularyTranslations.targetLangId));

    return assembleEntriesWithTranslations(entries, translations);
  },

  /**
   * Soft-delete: sets isActive = false on entry and all its translations.
   * Owner-scoped because the entry id rides in callback data a client can forge;
   * the translations are only touched once the entry update proved ownership.
   */
  async delete(entryId: number, userId: number): Promise<boolean> {
    const db = getDb();
    const now = new Date();
    return db.transaction(async (tx) => {
      const removed = await tx
        .update(vocabularyEntries)
        .set({ isActive: false, updatedAt: now })
        .where(
          and(
            eq(vocabularyEntries.id, entryId),
            eq(vocabularyEntries.userId, userId),
            eq(vocabularyEntries.isActive, true),
          ),
        )
        .returning({ id: vocabularyEntries.id });
      if (removed.length === 0) return false;
      // Live translations only, stamped with the entry's own timestamp: that pair is
      // how `restore` tells what this removal turned off from what was already off.
      await tx
        .update(vocabularyTranslations)
        .set({ isActive: false, updatedAt: now })
        .where(and(eq(vocabularyTranslations.entryId, entryId), eq(vocabularyTranslations.isActive, true)));
      return true;
    });
  },

  /**
   * Undo of {@link delete}: a flag flip and nothing else, so the grade, the review
   * schedule and the dictionary memberships come back exactly as they were —
   * re-saving through `create` would overwrite the stored translations instead.
   *
   * Only the translations that removal turned off come back, matched by the
   * timestamp `delete` stamps on the entry and on them alike. A translation can be
   * off for another reason — `create` reactivates only the languages a re-save
   * carries — and flipping it on here would resurrect a language the word had lost.
   */
  async restore(entryId: number, userId: number): Promise<boolean> {
    const db = getDb();
    const now = new Date();
    return db.transaction(async (tx) => {
      const removedEntry = and(
        eq(vocabularyEntries.id, entryId),
        eq(vocabularyEntries.userId, userId),
        eq(vocabularyEntries.isActive, false),
      );
      const [removed] = await tx
        .select({ removedAt: vocabularyEntries.updatedAt })
        .from(vocabularyEntries)
        .where(removedEntry)
        .for("update");
      if (!removed) return false;

      await tx.update(vocabularyEntries).set({ isActive: true, updatedAt: now }).where(removedEntry);
      const reactivated = await tx
        .update(vocabularyTranslations)
        .set({ isActive: true, updatedAt: now })
        .where(
          and(
            eq(vocabularyTranslations.entryId, entryId),
            eq(vocabularyTranslations.isActive, false),
            eq(vocabularyTranslations.updatedAt, removed.removedAt),
          ),
        )
        .returning({ id: vocabularyTranslations.id });
      // Nothing carries the stamp when the entry was touched after its removal. A word
      // back with no translations is the worse outcome, so bring them all back then.
      if (reactivated.length === 0) {
        await tx
          .update(vocabularyTranslations)
          .set({ isActive: true, updatedAt: now })
          .where(eq(vocabularyTranslations.entryId, entryId));
      }
      return true;
    });
  },

  /**
   * Persist the user's notification feedback grade for an entry.
   * Owner-scoped so a forged callback cannot rate another user's entry, and
   * active-only so a stale button on a removed word cannot grade its ghost.
   */
  async setDifficulty(entryId: number, userId: number, difficulty: VocabDifficulty): Promise<boolean> {
    const db = getDb();
    const updated = await db
      .update(vocabularyEntries)
      .set({ difficulty, updatedAt: new Date() })
      .where(
        and(
          eq(vocabularyEntries.id, entryId),
          eq(vocabularyEntries.userId, userId),
          eq(vocabularyEntries.isActive, true),
        ),
      )
      .returning({ id: vocabularyEntries.id });
    return updated.length > 0;
  },
};
