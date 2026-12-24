import { type MistakeSource, PRACTICE_EVENTS, type ProductEvent } from "@polyglot/core";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { languages, learningMistakes, productEvents, vocabularyEntries, wordReviewLog } from "../schema.js";

export interface PracticeStepRow {
  mode: string;
  event: ProductEvent;
  count: number;
  users: number;
}

export interface PracticeAnswersRow {
  sessionType: string;
  answers: number;
  /** Not known at all. */
  mistakes: number;
  /** Known only with help or effort. */
  hard: number;
  users: number;
}

export interface MissedWordRow {
  word: string;
  lang: string | null;
  /** Not in anyone's dictionary: a word of the ready-made set, named by its English text. */
  readyMade: boolean;
  answers: number;
  mistakes: number;
  users: number;
  /** What was most often answered instead. */
  given: string | null;
}

export interface MistakeKindRow {
  source: MistakeSource;
  category: string;
  count: number;
  users: number;
}

const COUNT = sql<number>`count(*)::int`;
const MISTAKES = sql<number>`(count(*) filter (where ${wordReviewLog.rating} = 'again'))::int`;

const since = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

/** What the admin panel shows of games and modes: how far people get, and which words and mistakes stop them. */
export const practiceStatsRepository = {
  async steps(days: number): Promise<PracticeStepRow[]> {
    const mode = sql<string>`coalesce(${productEvents.context}, '—')`;
    return getDb()
      .select({
        mode,
        event: productEvents.event,
        count: COUNT,
        users: sql<number>`count(distinct ${productEvents.userId})::int`,
      })
      .from(productEvents)
      .where(and(inArray(productEvents.event, [...PRACTICE_EVENTS]), gte(productEvents.createdAt, since(days))))
      .groupBy(productEvents.context, productEvents.event);
  },

  async answers(days: number): Promise<PracticeAnswersRow[]> {
    return getDb()
      .select({
        sessionType: wordReviewLog.sessionType,
        answers: COUNT,
        mistakes: MISTAKES,
        hard: sql<number>`(count(*) filter (where ${wordReviewLog.rating} = 'hard'))::int`,
        users: sql<number>`count(distinct ${wordReviewLog.userId})::int`,
      })
      .from(wordReviewLog)
      .where(and(isNotNull(wordReviewLog.rating), gte(wordReviewLog.reviewedAt, since(days))))
      .groupBy(wordReviewLog.sessionType)
      .orderBy(desc(COUNT));
  },

  async missedWords(days: number, limit = 50): Promise<MissedWordRow[]> {
    const word = sql<string>`coalesce(lower(${vocabularyEntries.original}), ${wordReviewLog.starterId})`;
    const lang = sql<string | null>`coalesce(${wordReviewLog.lang}, ${languages.code})`;
    const readyMade = sql<boolean>`${wordReviewLog.entryId} is null`;
    return getDb()
      .select({
        word,
        lang,
        readyMade,
        answers: COUNT,
        mistakes: MISTAKES,
        users: sql<number>`count(distinct ${wordReviewLog.userId})::int`,
        // Ignores rows with nothing given; null when none has it.
        given: sql<string | null>`mode() within group (order by ${wordReviewLog.given})`,
      })
      .from(wordReviewLog)
      .leftJoin(vocabularyEntries, eq(vocabularyEntries.id, wordReviewLog.entryId))
      .leftJoin(languages, eq(languages.id, vocabularyEntries.sourceLangId))
      .where(and(isNotNull(wordReviewLog.rating), gte(wordReviewLog.reviewedAt, since(days))))
      .groupBy(word, lang, readyMade)
      .having(sql`${MISTAKES} > 0`)
      .orderBy(desc(MISTAKES), desc(COUNT))
      .limit(limit);
  },

  /** Mistakes in what learners write and say, by the kind the check gave them. */
  async mistakeKinds(days: number): Promise<MistakeKindRow[]> {
    return getDb()
      .select({
        source: learningMistakes.source,
        category: learningMistakes.category,
        count: COUNT,
        users: sql<number>`count(distinct ${learningMistakes.userId})::int`,
      })
      .from(learningMistakes)
      .where(gte(learningMistakes.createdAt, since(days)))
      .groupBy(learningMistakes.source, learningMistakes.category)
      .orderBy(desc(COUNT));
  },
};
