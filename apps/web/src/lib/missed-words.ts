import type { GameWordRef } from "./use-game-words";

/** The word games that deal the words missed in another one. */
export type MissedWordsGame = "snake" | "feed";

export interface MissedWords {
  /** The language they were played in, or `ALL_LANGUAGES`. */
  language: string;
  again: number[];
  againStarters: string[];
}

// The local storage, not the session's: signing out clears it, and a link opened in a new tab finds the words there too.
const KEY = "polyglot.missedWords";
/** Long enough for a slow network; the same game opened later from the menu deals as usual. */
const FRESH_MS = 2 * 60_000;

export function handOver(to: MissedWordsGame, language: string, words: readonly GameWordRef[]): void {
  const again = words.flatMap(({ entryId }) => entryId ?? []);
  const againStarters = words.flatMap(({ entryId, starterId }) => (entryId === null && starterId ? starterId : []));
  try {
    localStorage.setItem(KEY, JSON.stringify({ to, at: Date.now(), language, again, againStarters }));
  } catch {
    // Storage off: the game opens with its usual words.
  }
}

/** For the opening they were meant for: read once. */
export function takeMissed(game: MissedWordsGame): MissedWords | null {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as
      | (Partial<MissedWords> & { to?: string; at?: number })
      | null;
    if (kept?.to !== game) return null;
    localStorage.removeItem(KEY);
    const { language, again, againStarters, at = 0 } = kept;
    const isFresh = Math.abs(Date.now() - at) < FRESH_MS;
    if (!isFresh || !language || !Array.isArray(again) || !Array.isArray(againStarters)) return null;
    return { language, again, againStarters };
  } catch {
    return null;
  }
}
