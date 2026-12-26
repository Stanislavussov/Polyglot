import type { FeedItem } from "@polyglot/core/word-feed";
import { readKept } from "./kept";
import type { DeviceStorage } from "./ports";

/** What closing the app must not lose. The game itself is short and is not resumed: its words keep falling. */
export interface SavedFeed {
  /** Left by a page from before the outbox. */
  unsent?: { entryId: number; result: string }[];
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
  /** Words are heard, not read, where the plan has pronunciation; off until the learner turns it on. */
  byEar: boolean;
  calm: boolean;
  /** The third miss ends the level; off until the learner turns it on. */
  threeLives: boolean;
}

export const FEED_KEY = "polyglot.feed";

const NOTHING_SAVED: SavedFeed = {
  day: "",
  seen: [],
  seenStarters: [],
  again: [],
  againStarters: [],
  fresh: [],
  level: 1,
  stars: 0,
  language: "",
  byEar: false,
  calm: false,
  threeLives: false,
};

export const loadFeed = (storage: DeviceStorage): SavedFeed => ({
  ...NOTHING_SAVED,
  ...readKept<Partial<SavedFeed>>(storage, FEED_KEY),
});
