/** What a learner chose and ticked on the Path of one language. */
export interface LearningPathState {
  lang: string;
  minutes: number;
  /** Ids of `pathSteps`, of every level the learner has been through. */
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
