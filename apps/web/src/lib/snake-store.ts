import type { SnakeItem, SnakeResult, SnakeSession } from "@polyglot/core/word-snake";
import type { AudioAccess } from "./types";

/** A word the learner finished, kept so they can come back to it after the game is gone. */
export interface HistoryWord {
  item: SnakeItem;
  language: string;
  /** "missed": described, but the monster did not guess it. */
  result: SnakeResult | "missed";
}

/** What closing the app mid-game must not lose. */
export interface SavedSnake {
  day: string;
  game: SnakeSession;
  /** Left by a page from before the outbox. */
  unsent?: { entryId: number; result: string }[];
  /** Words already played today, so another game brings new ones first. */
  seen: number[];
  // Optional: a game saved by an older version of the page has none of these.
  seenStarters?: string[];
  /** The language the learner chose to play in; it outlives the day. */
  language?: string;
  audio?: AudioAccess;
  /** Entries taken out of the dictionary from the game, so the word still offers to put them back. */
  removed?: number[];
  /** Finished words, the latest first; they outlive the day. */
  history?: HistoryWord[];
}

const KEY = "polyglot.snake";

export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/** Yesterday's game is not resumed: other words are due today. */
export function loadSnake(): SavedSnake | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as SavedSnake | null;
    return saved && Array.isArray(saved.game?.items) ? saved : null;
  } catch {
    return null;
  }
}

/** A game saved before words were kept still knows how its own went. */
export function historyOf(saved: SavedSnake): HistoryWord[] {
  if (saved.history) return saved.history;
  const { items, languageCode: language, results } = saved.game;
  return items.flatMap((item, i) => (results[i] ? [{ item, language, result: results[i] }] : [])).reverse();
}

export function saveSnake(saved: SavedSnake): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // A full or blocked storage loses only the way back into this game.
  }
}
