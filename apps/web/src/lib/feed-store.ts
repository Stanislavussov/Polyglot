import type { FeedItem, FeedResult } from "@polyglot/core/word-feed";

export interface FedWord {
  entryId: number;
  result: FeedResult;
}

/** What closing the app must not lose. The game itself is short and is not resumed: its words keep falling. */
export interface SavedFeed {
  /** Results the server has not confirmed yet. */
  unsent: FedWord[];
  /** The day `seen` belongs to: tomorrow the same words may be due again. */
  day: string;
  seen: number[];
  seenStarters: string[];
  /** Missed and not fed since: they open the next game, on any day. */
  again: number[];
  againStarters: string[];
  /** Ready-made words of the last game that are not in the dictionary: offered once more on the next visit. */
  fresh: FeedItem[];
  /** The level to play next. */
  level: number;
  /** Stars of all passed levels together. */
  stars: number;
  /** The language picked before a game, or "all"; empty until the learner picks one. */
  language: string;
  calm: boolean;
}

const KEY = "polyglot.feed";

export const NOTHING_SAVED: SavedFeed = {
  unsent: [],
  day: "",
  seen: [],
  seenStarters: [],
  again: [],
  againStarters: [],
  fresh: [],
  level: 1,
  stars: 0,
  language: "",
  calm: false,
};

export function loadFeed(): SavedFeed {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<SavedFeed> | null;
    return { ...NOTHING_SAVED, ...saved };
  } catch {
    return NOTHING_SAVED;
  }
}

export function saveFeed(saved: SavedFeed): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // A full or blocked storage loses only the way back to these words.
  }
}
