import type { SnakeResult, SnakeSession } from "@polyglot/core/word-snake";

export interface PlayedWord {
  entryId: number;
  result: SnakeResult;
}

/** What closing the app mid-game must not lose. */
export interface SavedSnake {
  day: string;
  game: SnakeSession;
  /** Results the server has not confirmed yet. */
  unsent: PlayedWord[];
  /** Words already played today, so another game brings new ones first. */
  seen: number[];
}

const KEY = "polyglot.snake";

export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/** Yesterday's game is not resumed: other words are due today. Its unsent results still are worth sending. */
export function loadSnake(): SavedSnake | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as SavedSnake | null;
    return saved && Array.isArray(saved.game?.items) && Array.isArray(saved.unsent) ? saved : null;
  } catch {
    return null;
  }
}

export function saveSnake(saved: SavedSnake): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // A full or blocked storage loses only the way back into this game.
  }
}
