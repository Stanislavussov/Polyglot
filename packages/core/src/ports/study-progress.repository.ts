/** What a learner has done in the lessons, by the number of the lesson: it outlives any correction of its text. */

export interface StudyProgress {
  lessonId: string;
  /** Parts done, 0-3. */
  part: number;
  /** By the id of the exercise. */
  answers: Record<string, string>;
  /** `YYYY-MM-DD` on the learner's calendar; null while the lesson is not finished. */
  finishedDay: string | null;
}

export interface GrammarTopicState {
  topicId: string;
  /** Clean returns so far; 3 means it is held for sure. */
  step: number;
  /** Local day of the next return; null when none is left. */
  dueOn: string | null;
  /** Two misses of three at the last return. */
  weak: boolean;
}

export interface StudyProgressRepository {
  list(userId: number, lang: string): Promise<StudyProgress[]>;
  /**
   * Answers are added to those stored and the further part wins, so two devices and a repeated send agree.
   * `finished`: true only for the call that finished the lesson.
   */
  save(
    userId: number,
    lang: string,
    patch: {
      lessonId: string;
      part: number;
      answers: Record<string, string>;
      hash: string;
      plan: string;
      finishedDay: string | null;
    },
  ): Promise<{ finished: boolean }>;
  topicStates(userId: number, lang: string): Promise<GrammarTopicState[]>;
  /** Written only over `fromStep` (null: no state yet), so a return sent twice counts once. */
  saveTopicState(
    userId: number,
    lang: string,
    state: GrammarTopicState,
    from: { step: number; dueOn: string | null } | null,
  ): Promise<boolean>;
}
