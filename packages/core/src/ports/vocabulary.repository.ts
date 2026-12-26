/**
 * Vocabulary Repository Port.
 * Types match the adapter implementation.
 */

// Re-export from core types for use in port interface
import type { Example, SourceUsage, Synonym, TranslationVariant } from "../modules/translation/types.js";

export type { Example, SourceUsage, Synonym, TranslationVariant } from "../modules/translation/types.js";

// Types matching the adapter implementation
export interface VocabularyTranslation {
  id: number;
  entryId: number;
  targetLangId: number;
  text: string;
  expressionType: string | null;
  equivalentNote: string | null;
  usageNote: string | null;
  connotationWarning: string | null;
  details: VocabTranslationDetails | null;
  srsEaseFactor: number;
  srsInterval: number;
  srsDueDate: Date | null;
  srsReviewCount: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VocabTranslationDetails {
  synonyms: Synonym[];
  examples: Example[];
  alternatives?: TranslationVariant[];
}

export type VocabularySource =
  | {
      type: "video";
      videoUrl: string;
      videoTitle: string;
      timestampSeconds: number | null;
    }
  | {
      type: "article";
      articleUrl: string;
      articleTitle: string;
    }
  | {
      /** Saved from a word-picker set; `runId` links back to `word_picker_runs`. */
      type: "wordPicker";
      runId: number;
      presetTitle: string;
    };

/** User feedback grade from notification cards: hard → repeat more often, easy → almost never. */
export type VocabDifficulty = "hard" | "normal" | "easy";

export interface VocabularyEntry {
  id: number;
  userId: number;
  original: string;
  sourceLangId: number;
  inputType: "word" | "phrase" | "sentence";
  emoji: string | null;
  nativeMeaning: string | null;
  sourceUsage: SourceUsage | null;
  source: VocabularySource | null;
  /** Saved etymology prose; optional so fixtures built before the column stay valid. */
  etymology?: string | null;
  /** Task 70 — translated on a "translate as written" override; excluded from notifications/SRS. */
  unverified: boolean;
  /** Notification feedback grade; null = unrated (treated as "normal"). */
  difficulty: VocabDifficulty | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface VocabularyEntryWithTranslations extends VocabularyEntry {
  translations: VocabularyTranslation[];
}

export interface CreateVocabularyInput {
  original: string;
  sourceLangId: number;
  inputType: "word" | "phrase" | "sentence";
  /** Card-header emoji. Optional: sentence entries omit it (persisted as null). */
  emoji?: string;
  nativeMeaning?: string;
  sourceUsage?: SourceUsage;
  source?: VocabularySource;
  /** Task 70 — flag the entry as unverified (translated as written). Defaults to false. */
  unverified?: boolean;
  translations: Array<{
    targetLangId: number;
    text: string;
    expressionType?: string;
    equivalentNote?: string;
    usageNote?: string;
    connotationWarning?: string;
    details: VocabTranslationDetails;
  }>;
}

export interface UpdateTranslationData {
  text?: string;
  expressionType?: string | null;
  equivalentNote?: string | null;
  usageNote?: string | null;
  connotationWarning?: string | null;
  details?: VocabTranslationDetails;
}

export interface SrsDueVocabularyCard {
  translationId: number;
  entryId: number;
  original: string;
  sourceLangId: number;
  targetLangId: number;
  inputType: "word" | "phrase" | "sentence";
  emoji: string | null;
  nativeMeaning: string | null;
  sourceUsage: SourceUsage | null;
  text: string;
  expressionType: string | null;
  equivalentNote: string | null;
  usageNote: string | null;
  connotationWarning: string | null;
  details: VocabTranslationDetails | null;
  /** The entry's user grade; `hard` is what makes a correct recall worth praising (momentum §2.2 S2). */
  difficulty: VocabDifficulty | null;
  srsEaseFactor: number;
  srsInterval: number;
  srsDueDate: Date | null;
  srsReviewCount: number;
}

/** One live translation row's SM-2 state — what a rating needs to reschedule it from. */
/** Entries sharing one (strongest interval, ever rated) pair. */
export interface EntrySrsLevel {
  interval: number;
  reviewed: boolean;
  entries: number;
}

export interface EntrySrsRow {
  translationId: number;
  srsEaseFactor: number;
  srsInterval: number;
  srsDueDate: Date | null;
  srsReviewCount: number;
}

export interface UpdateSrsStateInput {
  easeFactor: number;
  interval: number;
  dueDate: Date;
  reviewCount: number;
}

/** Sort order for the dictionary browse list. */
export type DictionaryListSort = "recent" | "alpha";

/** Narrowing filters for the dictionary browse list; every field is optional and they combine with AND. */
export interface DictionaryFilters {
  /** Only words written in this language (the entry's source language). */
  langId?: number;
  inputType?: "word" | "phrase" | "sentence";
  /** The notification/review grade; "normal" also matches a word never graded. */
  difficulty?: VocabDifficulty;
  /** due = a language is due now; new = never reviewed; learned = every language past the mature interval. */
  review?: "due" | "new" | "learned";
  /** Only words that this dictionary does not have yet. */
  notInDictionaryId?: number;
}

/** Optional filters/ordering for the paginated dictionary browse list. */
export interface DictionaryListOptions extends DictionaryFilters {
  /** Ordering: "recent" = newest first (default), "alpha" = A→Z by original. */
  sort?: DictionaryListSort;
  /** Case-insensitive substring filter on the original term or any translation. Empty/whitespace = no filter. */
  search?: string;
}

/** A stretch of the dictionary, a day as a rule. Every answer counts, whether to a card or in a game; `again` is a wrong one. */
export interface DayWordCounts {
  /** Learnt before and still to be repeated: due when its first answer came, or by now while there is none. */
  due: number;
  /** Answered in it and learnt before. */
  repeated: number;
  /** Never answered right yet. */
  unlearnt: number;
  /** Answered right for the first time in it. */
  learnt: number;
}

export interface StudiedWords {
  saved: { word: string; at: Date }[];
  /** `knownSince`: the first answer ever that showed the word is known; null when there is none yet. */
  answered: { word: string; at: Date; knownSince: Date | null }[];
}

export interface VocabularyRepository {
  findById(id: number): Promise<VocabularyEntryWithTranslations | null>;
  findByUser(userId: number, page?: number, pageSize?: number): Promise<VocabularyEntryWithTranslations[]>;
  findByOriginalAndSource(
    userId: number,
    original: string,
    sourceLangId: number,
  ): Promise<VocabularyEntryWithTranslations | null>;
  findOriginalsByUserAndSource(userId: number, sourceLangId: number): Promise<string[]>;
  create(userId: number, input: CreateVocabularyInput): Promise<{ id: number }>;
  updateEntry(
    entryId: number,
    data: {
      emoji?: string | null;
      nativeMeaning?: string | null;
      sourceUsage?: SourceUsage | null;
      source?: VocabularySource | null;
      etymology?: string | null;
    },
  ): Promise<void>;
  updateTranslation(entryId: number, targetLangId: number, data: UpdateTranslationData): Promise<VocabularyTranslation>;
  /** Replace all translations for an entry (full card regen) — see adapter for upsert/SRS-preserving semantics. */
  updateAllTranslations(
    entryId: number,
    translations: Array<{
      targetLangId: number;
      text: string;
      expressionType?: string;
      equivalentNote?: string;
      usageNote?: string;
      connotationWarning?: string;
      details: VocabTranslationDetails;
    }>,
  ): Promise<VocabularyTranslation[]>;
  /** With `dictionaryId`, here and in the two below, only words of that dictionary. */
  findDueForSrs(userId: number, now: Date, limit: number, dictionaryId?: number): Promise<SrsDueVocabularyCard[]>;
  /** Not-yet-due live cards, weakest first: entry graded hard, then lowest ease, then soonest due. */
  findAheadForSrs(userId: number, now: Date, limit: number, dictionaryId?: number): Promise<SrsDueVocabularyCard[]>;
  /** Translations at or past the "stuck" SRS interval — the counter behind `mature` (momentum §3.10). */
  countMatureTranslations(userId: number, minInterval: number): Promise<number>;
  /** Every active entry by its strongest live row, grouped — the input of the word-stage counts. */
  countEntriesBySrsLevel(userId: number): Promise<EntrySrsLevel[]>;
  /** Words (entries) with at least one row matching `findDueForSrs`'s predicate. */
  countDueForSrs(userId: number, now: Date, dictionaryId?: number): Promise<number>;
  /**
   * Here and in the ones below that take `lang`, a word is of a language when it was saved in it, or in the learner's own language with a
   * translation into it. One saved in another studied language is not, though its card has a translation too.
   *
   * Words that came into the dictionary in this time, from anywhere, and are still there.
   */
  countAddedBetween(userId: number, from: Date, to: Date, lang: string): Promise<number>;
  /** Words never answered right yet, in cards or in a game, the newest first; without `lang`, of every language. */
  findUnlearnt(userId: number, limit: number, lang?: string): Promise<SrsDueVocabularyCard[]>;
  /** The rest of `findDueForSrs`: due by `now` and answered right before. The longest due come first, so a day's own `due` do too. */
  findDueLearnt(userId: number, now: Date, limit: number, lang?: string): Promise<SrsDueVocabularyCard[]>;
  countForDay(userId: number, now: Date, stretch: { start: Date; end: Date }, lang: string): Promise<DayWordCounts>;
  /** The words themselves behind the counts of `countForDay` and `countAddedBetween`, over a longer stretch. */
  listStudied(userId: number, stretch: { start: Date; end: Date }, lang: string): Promise<StudiedWords>;
  /** The same words as cards, each once: what was saved or answered in the stretch and is still in the dictionary. */
  findStudiedCards(userId: number, stretch: { start: Date; end: Date }, lang: string): Promise<SrsDueVocabularyCard[]>;
  updateSrsState(translationId: number, state: UpdateSrsStateInput): Promise<void>;
  /** Live SRS rows of one owned entry — a rating grades the word, so every language row is rescheduled. */
  findEntrySrsRows(userId: number, entryId: number): Promise<EntrySrsRow[]>;
  /** One owned entry as the review card the deck would draw for it — its soonest-due live row; null when it has none. */
  findEntrySrsCard(userId: number, entryId: number): Promise<SrsDueVocabularyCard | null>;
  search(userId: number, query: string): Promise<VocabularyEntryWithTranslations[]>;
  countByUser(userId: number, dictionaryId?: number, search?: string, filters?: DictionaryFilters): Promise<number>;
  findByUserPaginated(
    userId: number,
    offset: number,
    limit: number,
    dictionaryId?: number,
    options?: DictionaryListOptions,
  ): Promise<VocabularyEntryWithTranslations[]>;
  /** Soft-delete the user's own active entry. Owner-scoped; returns false when no row matched. */
  delete(entryId: number, userId: number): Promise<boolean>;
  /** Undo a soft-delete of the user's own entry. Owner-scoped; returns false when there was nothing removed to restore. */
  restore(entryId: number, userId: number): Promise<boolean>;
  /** Persist the user's notification feedback grade. Owner-scoped; returns false when no row matched. */
  setDifficulty(entryId: number, userId: number, difficulty: VocabDifficulty): Promise<boolean>;
}
