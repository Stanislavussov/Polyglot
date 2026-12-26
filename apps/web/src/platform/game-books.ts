import type { RunPhrase } from "@polyglot/core/run-phrases";
import type { WordPair } from "@polyglot/core/slope-pairs";
import type { GameBooks } from "../client/game-ports";
import { loadPart } from "./load-part";

export const gameBooks: GameBooks = {
  phrases: async () =>
    (await loadPart("run-phrases", () => import("@polyglot/core/run-phrases.json")))
      .default as unknown as readonly RunPhrase[],
  pairs: async () =>
    (await loadPart("slope-pairs", () => import("@polyglot/core/slope-pairs.json")))
      .default as unknown as readonly WordPair[],
  memes: async () => (await loadPart("memes", () => import("@polyglot/core/memes"))).MEMES,
};
