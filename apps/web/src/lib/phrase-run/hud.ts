import type { RunPhrase } from "@polyglot/core/run-phrases";
import type { Hunt, ItemKind } from "./run";

export type RunNote =
  | "jump"
  | "slide"
  | "stack"
  | "stackAgain"
  | "right"
  | "back"
  | "remember"
  | "life"
  | "pairs"
  | "hard"
  | ItemKind
  | "guard"
  | "spare"
  | "dash"
  | "letter"
  | "word";
export type RunMove = "left" | "right" | "jump" | "duck";

/** What is told beside the picture of a run. */
export interface RunHud {
  /** Null in a run without lives. */
  lives: number | null;
  coins: number;
  done: number;
  total: number;
  phrase: RunPhrase;
  /** Gaps of the phrase already filled. */
  filled: number;
  /** The part whose word was missed just now. */
  missedPart: number | null;
  words: readonly string[] | null;
  lane: number;
  /** What a coin is worth now. */
  worth: number;
  spare: boolean;
  shield: boolean;
  magnet: boolean;
  /** A hint has already taken a word off this gate. */
  hinted: boolean;
  hunt: Hunt | null;
  note: RunNote | null;
}

export interface RunResult {
  won: boolean;
  right: number;
  gates: number;
  best: number;
  coins: number;
  missed: readonly RunPhrase[];
}
