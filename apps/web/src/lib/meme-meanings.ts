import type { Meme } from "@polyglot/core/meme-talk";

/** What a meme means, told to somebody who would rather not describe it. */
export interface MemeMeaning {
  /** The words on the picture, in the learner's language. */
  says?: string;
  joke: string;
}

export type MemeMeanings = Readonly<Record<string, MemeMeaning>>;

/** Where a language has no texts, and in English, the meme's own `joke` says it. */
export const meaningOf = (meme: Meme, meanings: MemeMeanings): MemeMeaning => meanings[meme.id] ?? { joke: meme.joke };
