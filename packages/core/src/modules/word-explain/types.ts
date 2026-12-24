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

/** One mistake in a description; `fragment` is copied from it, so the browser can underline it. */
export interface ExplainMistake {
  fragment: string;
  correction: string;
  /** Why, in the interface language. */
  explanation: string;
}

/** What the monster says to one description. */
export type ExplainAnswer =
  | {
      status: "guessed" | "missed";
      /** The right word alone, or the wrong guesses. */
      guesses: string[];
      /** The description without its language mistakes; null when there were none. */
      corrected: string | null;
      /** Empty when nothing was corrected. */
      mistakes: ExplainMistake[];
      /** What to add, in the interface language; only after a miss. */
      tip: string | null;
      definition: string;
    }
  /** The description says the word itself; no attempt is spent. */
  | { status: "named"; said: string }
  | { status: "other_language" };
