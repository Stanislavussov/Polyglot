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

/** A word met in a game. Exactly one of the ids is set; `lang` always comes with a ready-made one. */
export interface PlayedGameWord {
  entryId: number | null;
  starterId: string | null;
  lang: string | null;
}

export interface WordReviewRepository {
  logReview(userId: number, entryId: number, sessionType: string, details?: AnswerDetails): Promise<void>;
  /** An answer that is no review: it moves no schedule and earns no momentum. */
  logPractice(userId: number, word: AnsweredWord, sessionType: string, details?: AnswerDetails): Promise<void>;
  /** The words answered last in these games, each once per language, the longest ago first. */
  findPlayedWords(userId: number, sessionTypes: readonly string[], limit: number): Promise<PlayedGameWord[]>;
  /** Dictionary words with at least one right answer in this time, each once. */
  findAnsweredRight(userId: number, from: Date, to: Date): Promise<number[]>;
  /** Dictionary words answered since then, those missed most often first. */
  countAnswers(userId: number, since: Date, limit: number): Promise<{ word: string; right: number; wrong: number }[]>;
  hasAnswer(userId: number, answerId: string): Promise<boolean>;
}
