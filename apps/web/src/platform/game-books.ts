import type { RunPhrase } from "@polyglot/core/run-phrases";
import type { WordPair } from "@polyglot/core/slope-pairs";
import type { GameBooks } from "../client/game-ports";
import type { MemeMeanings } from "../lib/meme-meanings";
import { loadPart } from "./load-part";

// Prepared beforehand like the pairs of the slope: the meaning opens at once and spends nothing of the day's allowance.
const meanings = import.meta.glob<MemeMeanings>("../memes/meme-meanings.*.json", { import: "default" });

export const gameBooks: GameBooks = {
  phrases: async () =>
    (await loadPart("run-phrases", () => import("@polyglot/core/run-phrases.json")))
      .default as unknown as readonly RunPhrase[],
  pairs: async () =>
    (await loadPart("slope-pairs", () => import("@polyglot/core/slope-pairs.json")))
      .default as unknown as readonly WordPair[],
  async memeMeanings(lang) {
    const load = meanings[`../memes/meme-meanings.${lang}.json`];
    return load ? loadPart("meme-meanings", load) : {};
  },
  memes: async () => (await loadPart("memes", () => import("@polyglot/core/memes"))).MEMES,
};
