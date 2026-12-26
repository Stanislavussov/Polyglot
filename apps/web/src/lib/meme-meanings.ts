import type { Meme } from "@polyglot/core/meme-talk";
import { loadPart } from "./load-part";

/** What a meme means, told to somebody who would rather not describe it. */
export interface MemeMeaning {
  /** The words on the picture, in the learner's language. */
  says?: string;
  joke: string;
}

export type MemeMeanings = Readonly<Record<string, MemeMeaning>>;

// Prepared beforehand like the pairs of the slope: the meaning opens at once and spends nothing of the day's allowance.
const loaders = import.meta.glob<MemeMeanings>("../memes/meme-meanings.*.json", { import: "default" });

/** Empty for English: there the meme's own `joke` says it. */
export async function loadMemeMeanings(lang: string): Promise<MemeMeanings> {
  const load = loaders[`../memes/meme-meanings.${lang}.json`];
  return load ? loadPart("meme-meanings", load) : {};
}

export const meaningOf = (meme: Meme, meanings: MemeMeanings): MemeMeaning => meanings[meme.id] ?? { joke: meme.joke };
