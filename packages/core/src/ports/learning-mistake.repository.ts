/**
 * Every mistake a learner made, from any section (Task 90): spoken in a conversation, or
 * written in a grammar check. Mistakes come back for review until fixed several times in a row.
 */

export type MistakeSource = "conversation" | "grammar_check";

export interface NewLearningMistake {
  userId: number;
  source: MistakeSource;
  sessionId: string | null;
  turnId: number | null;
  lang: string;
  /** The sentence the mistake was made in, so the review card can show it in context. */
  context: string;
  fragment: string;
  correction: string;
  category: string;
  explanation: string;
  example: string;
}

export interface MistakeSrsState {
  easeFactor: number;
  interval: number;
  reviewCount: number;
  /** Right answers in a row; the mistake counts as fixed once it reaches the resolve streak. */
  streak: number;
  dueDate: Date;
}

export interface LearningMistake extends NewLearningMistake, MistakeSrsState {
  id: number;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface MistakeCategoryCount {
  category: string;
  count: number;
}

export interface LearningMistakeRepository {
  addMany(mistakes: NewLearningMistake[]): Promise<LearningMistake[]>;
  deleteForTurn(turnId: number): Promise<void>;
  listForSession(sessionId: string, userId: number): Promise<LearningMistake[]>;
  get(id: number, userId: number): Promise<LearningMistake | null>;
  /** Unresolved mistakes due at `now`, oldest due first. */
  listDue(userId: number, now: Date, limit: number): Promise<LearningMistake[]>;
  countDue(userId: number, now: Date): Promise<number>;
  saveReview(id: number, state: MistakeSrsState, resolvedAt: Date | null): Promise<void>;
  list(
    userId: number,
    input: { source: MistakeSource | null; resolved: boolean; limit: number; offset: number },
  ): Promise<LearningMistake[]>;
  /** Mistakes made since `since`, by category, most frequent first. */
  categoryCounts(userId: number, since: Date): Promise<MistakeCategoryCount[]>;
  /** Unresolved and resolved totals, for the dashboard header. */
  totals(userId: number): Promise<{ open: number; resolved: number }>;
}
