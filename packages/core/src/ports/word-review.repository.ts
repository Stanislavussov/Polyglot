import type { SrsRating } from "../modules/srs/types.js";

/** How one answer went, for the analysis of words and mistakes. */
export interface AnswerDetails {
  /** `again` is a mistake in every game and mode. */
  rating?: SrsRating;
  /** The language the word was asked in. */
  lang?: string;
  /** Wrong tries before the answer. */
  misses?: number;
  /** What was answered instead of the word. */
  given?: string;
  /** Made by the client: an answer sent again after a lost reply is written once. */
  answerId?: string;
  /** When it was given, if it reached the server later. */
  at?: Date;
}

/** A dictionary entry, or a ready-made word that is not in the dictionary. */
export type AnsweredWord = { entryId: number } | { starterId: string; lang: string };

export interface WordReviewRepository {
  logReview(userId: number, entryId: number, sessionType: string, details?: AnswerDetails): Promise<void>;
  /** An answer that is no review: it moves no schedule and earns no momentum. */
  logPractice(userId: number, word: AnsweredWord, sessionType: string, details?: AnswerDetails): Promise<void>;
  hasAnswer(userId: number, answerId: string): Promise<boolean>;
}
