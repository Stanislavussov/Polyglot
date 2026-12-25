/** Lessons written beforehand (Task 102): they reach the database by migration, and the app only reads them. */
import type { GrammarTexts, GrammarTopic } from "../modules/grammar-track/types.js";

export interface StudyTopicRow {
  /** Of the topic as published: marks and complaints hold for this version alone. */
  hash: string;
  topic: GrammarTopic;
  /** By interface language: the one asked for, and English to fall back to. */
  texts: Partial<Record<string, GrammarTexts>>;
}

/** `read`: a native reader confirmed it. `hidden`: taken from learners. `shown`: put back. */
export type StudyMarkKind = "read" | "hidden" | "shown";

export interface StudyMark {
  /** A topic `en.verb.past-background`, or one exercise of it `en.verb.past-background#l1/3`. */
  ref: string;
  hash: string;
  mark: StudyMarkKind;
  createdAt: Date;
}

export interface NewStudyMark extends Omit<StudyMark, "createdAt"> {
  userId: number | null;
  note: string | null;
}

export interface StudyContentRepository {
  /** Languages that have topics, whoever may see them. */
  languages(): Promise<string[]>;
  /** Published and not withdrawn. Rows of a format this code does not know are passed over. */
  topics(lang: string, uiLang: string): Promise<StudyTopicRow[]>;
  /** The marks of a language, oldest first: the last one of a ref and hash is in force. */
  marks(lang: string): Promise<StudyMark[]>;
  addMark(mark: NewStudyMark): Promise<void>;
  /** How often each answer to an exercise was given; no learner is named. */
  countAnswers(answers: readonly { ref: string; hash: string; answer: string }[]): Promise<void>;
  answerCounts(ref: string, hash: string): Promise<{ answer: string; count: number }[]>;
}
