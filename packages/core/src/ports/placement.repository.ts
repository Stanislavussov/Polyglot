import type { PlacementRange } from "../modules/placement/placement.js";

export interface NewPlacementResult extends PlacementRange {
  userId: number;
  lang: string;
  /** What was answered, see `playPlacement`. */
  answers: string;
  /** Ids of the questions answered wrong: a question most people miss is a bad question. */
  missed: string[];
}

export interface PlacementResult extends NewPlacementResult {
  takenAt: Date;
}

/** The level a learner really has, by language. Every test is kept, so movement can be seen. */
export interface PlacementRepository {
  add(result: NewPlacementResult): Promise<void>;
  /** The newest result of every language tested. */
  latest(userId: number): Promise<PlacementResult[]>;
  /** Every result, the oldest first. */
  all(userId: number): Promise<PlacementResult[]>;
}
