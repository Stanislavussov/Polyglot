import type { ProductEvent } from "../../ports/product-event.repository.js";

/** Every game and way to learn, the same names on the website and in the bot. */
export const PRACTICE_MODES = [
  "cards",
  "snake",
  "feed",
  "explain",
  "run",
  "lock",
  "slope",
  "radio",
  "kids",
  "pick",
  "expressions",
  "memes",
  "videos",
  "articles",
  "talk",
  "lesson",
  "rules",
  "grammar",
  "mentor",
  "mistakes",
] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

/** The funnel of a mode: looked at it, began, got to its end or its result, kept a word from it. */
export const PRACTICE_STEPS = ["opened", "started", "finished", "saved"] as const;
export type PracticeStep = (typeof PRACTICE_STEPS)[number];

export const practiceEvent = (step: PracticeStep): ProductEvent => `practice.${step}`;

/** Kept while other product events are pruned: how a game does is compared over months. */
export const PRACTICE_EVENTS: readonly ProductEvent[] = PRACTICE_STEPS.map(practiceEvent);
