import type { WordPair } from "@polyglot/core/slope-pairs";
import type { Answer, Word } from "./ride";

/** What is told beside the picture of a ride. */
export interface SlopeHud {
  done: number;
  total: number;
  /** The word the skier holds. */
  head: string;
  /** The word on its way, or null. */
  word: Word | null;
  /** The last answer, still to be read while no word is on its way. */
  answer: Answer | null;
}

export interface SlopeResult {
  pairs: number;
  right: number;
  streak: number;
  played: ReadonlyMap<string, boolean>;
  missed: readonly WordPair[];
}

/** The texts lie over the picture: the skier rides between them. */
export interface Room {
  top: number;
  bottom: number;
}
