import type { SnakeItem } from "../word-snake/items.js";

/** Two or three sentences. A longer text is no longer a definition. */
export const MAX_EXPLANATION_LENGTH = 300;

export interface ExplainGame {
  languageCode: string;
  items: SnakeItem[];
  /** How a description may begin, in the language played. */
  opener: string | null;
}

/** The client names a word it was dealt; the text always comes from the dictionary or the ready-made set. */
export type ExplainWordRef = { entryId: number } | { starterId: string };

/** A better word for what the learner said the long way or not quite right. */
export interface ExplainSwap {
  /** Copied from the description. */
  said: string;
  better: string;
  /** Of the better word, in the interface language. */
  meaning: string;
}

/** A word that helps to describe the word played. */
export interface ExplainHelper {
  text: string;
  meaning: string;
}

/** What the monster says to one description. */
export type ExplainAnswer =
  | {
      status: "guessed" | "missed";
      /** The right word alone, or the wrong guesses. "guessed" also when only the judge found the description good enough. */
      guesses: string[];
      /** Words only, never grammar or punctuation: most descriptions are dictated, and the slip may be the recogniser's. */
      swaps: ExplainSwap[];
      helpers: ExplainHelper[];
      definition: string;
      /** One sentence with the word played. */
      example: string;
    }
  /** The description says the word itself; no attempt is spent. */
  | { status: "named"; said: string }
  | { status: "other_language" };
