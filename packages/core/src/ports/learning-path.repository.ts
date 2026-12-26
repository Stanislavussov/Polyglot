import type { PathPractice } from "../modules/learning-path/learning-path.js";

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

export type PathLoad = "lighter" | "same" | "more";
export type PathCheckupAnswer = "ok" | "kept";

/** What a look at the learner's progress says and changes. */
export interface PathCheckupNote {
  /** The language it is written in. */
  written: string;
  /** What already works, then what to do next. */
  good: string;
  next: string;
  load: PathLoad;
  /** The way to practise that helps most now. */
  focus: PathPractice | null;
}

export interface PathCheckup {
  lang: string;
  day: string;
  note: PathCheckupNote | null;
  answer: PathCheckupAnswer | null;
  at: Date;
}

export interface LearningPathRepository {
  /** The latest first. */
  checkups(userId: number, since: Date): Promise<PathCheckup[]>;
  /** False when somebody has already begun one for this day: two open pages must not ask the AI twice. */
  claimCheckup(userId: number, lang: string, day: string, at: Date): Promise<boolean>;
  updateCheckup(
    userId: number,
    lang: string,
    day: string,
    patch: Partial<Pick<PathCheckup, "note" | "answer">>,
  ): Promise<void>;
  list(userId: number): Promise<LearningPathState[]>;
  save(userId: number, lang: string, patch: Partial<Omit<LearningPathState, "lang">>): Promise<void>;
}
