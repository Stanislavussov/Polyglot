/** What a learner chose and ticked on the Path of one language. */
export interface LearningPathState {
  lang: string;
  minutes: number;
  /** Ids of the skills ticked, of every level; before 2026-12-26 of four broad steps a level (`doneSkills` reads both). */
  steps: string[];
  /** The learner's local day of the last practice they ticked. */
  practicedOn: string | null;
  /** The local day the learner last set out on the plan. */
  startedOn: string | null;
}

export interface LearningPathRepository {
  list(userId: number): Promise<LearningPathState[]>;
  save(userId: number, lang: string, patch: Partial<Omit<LearningPathState, "lang">>): Promise<void>;
}
