/** What the model said about the last week (`advice.ts`), and what it changed. */
export interface PathAdvice {
  /** For the learner, in their interface language. */
  text: string;
  /** Ids of the skills to take up first. */
  focus: string[];
  /** Another pace worth offering; the choice stays the learner's. */
  minutes: number | null;
  /** Ids of the skills ticked by then: what is new next time is what is not here. Not kept before 2026-12-26. */
  steps?: string[];
}

/** What the model said about the last month. */
export interface PathMonth {
  text: string;
  steps: string[];
}

export type SummarySpan = "week" | "month";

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
  advisedAt: Date | null;
  advice: PathAdvice | null;
  monthAt: Date | null;
  month: PathMonth | null;
  /** The learner's words to themselves. For their eyes only: no reminder quotes it and no model reads it. */
  note: string | null;
  /** The length of the short route under way (core `short-plan.ts`) and the local day it began; null: none. */
  shortDays: number | null;
  shortFrom: string | null;
}

export interface LearningPathRepository {
  list(userId: number): Promise<LearningPathState[]>;
  /** Takes the turn to ask for a summary, unless one was taken after `last`: two open pages must not pay for two. */
  claimSummary(userId: number, lang: string, span: SummarySpan, now: Date, last: Date): Promise<boolean>;
  save(userId: number, lang: string, patch: Partial<Omit<LearningPathState, "lang">>): Promise<void>;
}
