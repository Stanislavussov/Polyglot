import type { SnakeItem, SnakeResult, SnakeSession } from "@polyglot/core/word-snake";
import type { AudioAccess } from "../lib/types";
import { readKept } from "./kept";
import type { DeviceStorage } from "./ports";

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
  removed?: readonly number[];
  /** Finished words, the latest first; they outlive the day. */
  history?: HistoryWord[];
}

export const SNAKE_KEY = "polyglot.snake";

export function loadSnake(storage: DeviceStorage): SavedSnake | null {
  const saved = readKept<SavedSnake>(storage, SNAKE_KEY);
  return saved && Array.isArray(saved.game?.items) ? saved : null;
}

/** A game saved before words were kept still knows how its own went. */
export function historyOf(saved: SavedSnake): HistoryWord[] {
  if (saved.history) return saved.history;
  const { items, languageCode: language, results } = saved.game;
  return items.flatMap((item, i) => (results[i] ? [{ item, language, result: results[i] }] : [])).reverse();
}
