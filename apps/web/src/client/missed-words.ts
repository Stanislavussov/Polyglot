import type { MissedWordsGame } from "../lib/game-next";
import type { GameWordRef } from "./game-words";
import { keep, readKept } from "./kept";
import type { DeviceStorage } from "./ports";

export interface MissedWords {
  /** The language they were played in, or `ALL_LANGUAGES`. */
  language: string;
  again: number[];
  againStarters: string[];
}

// Kept for good, not for the visit: signing out clears it, and a link opened in a new tab finds the words there too.
const KEY = "polyglot.missedWords";
/** Long enough for a slow network; the same game opened later from the menu deals as usual. */
const FRESH_MS = 2 * 60_000;

/** The words missed in one game, on their way to another. */
export function handOver(
  storage: DeviceStorage,
  to: MissedWordsGame,
  language: string,
  words: readonly GameWordRef[],
): void {
  const again = words.flatMap(({ entryId }) => entryId ?? []);
  const againStarters = words.flatMap(({ entryId, starterId }) => (entryId === null && starterId ? starterId : []));
  keep(storage, KEY, { to, at: Date.now(), language, again, againStarters });
}

/** For the opening they were meant for: read once. */
export function takeMissed(storage: DeviceStorage, game: MissedWordsGame): MissedWords | null {
  const kept = readKept<Partial<MissedWords> & { to?: string; at?: number }>(storage, KEY);
  if (kept?.to !== game) return null;
  storage.set(KEY, null);
  const { language, again, againStarters, at = 0 } = kept;
  const isFresh = Math.abs(Date.now() - at) < FRESH_MS;
  if (!isFresh || !language || !Array.isArray(again) || !Array.isArray(againStarters)) return null;
  return { language, again, againStarters };
}
