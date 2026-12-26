import type { PracticeMode, PracticeStep } from "@polyglot/core/practice";
import type { CardFrontFields, Rating, ReviewState } from "../lib/types";

// What a screen needs from outside itself, by what it is for and never by who does it. Each app gives its own
// (the site in `platform/web-ports.ts`). A port, or a method of one, is added when a screen needs it, not before.

/** Which words to review: one dictionary, those never recalled yet, or the due ones recalled before; without any, whatever is due. */
export interface ReviewDeck {
  dictionary?: number;
  unlearnt?: boolean;
  learnt?: boolean;
}

/** Fails with `ApiError` when the server refused. */
export interface ReviewApi {
  reviewNext: (seen: readonly number[], deck?: ReviewDeck) => Promise<ReviewState>;
  reviewCard: (entryId: number) => Promise<ReviewState>;
  rate: (entryId: number, rating: Rating, seen: readonly number[], deck?: ReviewDeck) => Promise<ReviewState>;
  removeEntry: (entryId: number) => Promise<unknown>;
  restoreEntry: (entryId: number) => Promise<unknown>;
  cardFront: () => Promise<CardFrontFields>;
  setCardFront: (field: keyof CardFrontFields, enabled: boolean) => Promise<unknown>;
}

export interface Haptics {
  play: (event: "tick" | "tap" | "success" | "error") => void;
}

/** How far the learner got in a mode, for the analysis. */
export interface PracticeLog {
  step: (mode: PracticeMode, step: PracticeStep) => void;
}

export interface Clock {
  /** Milliseconds that only go forward; not the time of day. */
  now: () => number;
}

/** Kept on this device until midnight. */
export interface TodayStorage {
  read: <T>(key: string) => T | null;
  write: <T>(key: string, value: T) => void;
}

export interface Ports {
  reviewApi: ReviewApi;
  haptics: Haptics;
  practiceLog: PracticeLog;
  clock: Clock;
  today: TodayStorage;
}
