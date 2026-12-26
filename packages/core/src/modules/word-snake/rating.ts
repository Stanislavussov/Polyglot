import type { SnakeResult } from "./session.js";

/**
 * What a played word tells the review schedule. Building it unaided is a recall, a hint means it
 * was only half there, and a skip means it was not. A stray swipe is no evidence, so a word solved
 * after a miss but without a hint still counts as recalled. What is too weak a sign to move the schedule at all comes
 * marked `practice` (`onlyPractice` in session.ts).
 */
export const SNAKE_REVIEW_RATING = {
  solved: "good",
  helped: "hard",
  skipped: "again",
} as const satisfies Record<SnakeResult, string>;
