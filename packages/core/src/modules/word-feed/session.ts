export interface FeedOption {
  text: string;
  /** What this option means, in the learner's native language: said when it was the wrong one. */
  meaning: string;
  lang: string;
}

/** One order of the monster: feed it `clue` said in `lang`. */
export interface FeedItem {
  /** The dictionary entry the word came from; null for a ready-made word that is not saved. */
  entryId: number | null;
  /** The ready-made word the item came from (`StarterWord.id`). */
  starterId?: string;
  answer: string;
  clue: string;
  clueLang?: string;
  lang: string;
  /** Up for review now. Picking one of three is weak evidence, so only a due word is graded for a right answer. */
  due: boolean;
  options: FeedOption[];
  /** Index of the right option. */
  right: number;
}

export type FeedResult = "fed" | "missed";

/** Plain JSON: the server deals it, the browser plays it. */
export interface FeedSession {
  items: FeedItem[];
  index: number;
  lives: number;
  streak: number;
  bestStreak: number;
  score: number;
  results: FeedResult[];
}

export interface FeedEvent {
  type: FeedResult;
  item: FeedItem;
  points: number;
}

export const FEED_LIVES = 3;
const POINTS_PER_WORD = 10;
const WORDS_PER_MULTIPLIER = 3;
const MAX_MULTIPLIER = 5;
const SLOWEST_FALL_SECONDS = 10;
const FASTEST_FALL_SECONDS = 4.5;
const SPEED_UP = 0.94;

export function createFeedSession(items: readonly FeedItem[]): FeedSession {
  return { items: [...items], index: 0, lives: FEED_LIVES, streak: 0, bestStreak: 0, score: 0, results: [] };
}

export function feedFinished(session: FeedSession): boolean {
  return session.lives <= 0 || session.index >= session.items.length;
}

function feedMultiplier(streak: number): number {
  return Math.min(MAX_MULTIPLIER, 1 + Math.floor(streak / WORDS_PER_MULTIPLIER));
}

/** How long the options take to reach the ground: every word eaten makes the next one a little faster. */
export function feedFallSeconds(session: FeedSession): number {
  const fed = session.results.filter((result) => result === "fed").length;
  return Math.max(FASTEST_FALL_SECONDS, SLOWEST_FALL_SECONDS * SPEED_UP ** fed);
}

/** `choice` is the option given to the monster, or null when the right one hit the ground. */
export function playFeed(
  session: FeedSession,
  choice: number | null,
): { session: FeedSession; event: FeedEvent | null } {
  const item = session.items[session.index];
  if (!item || feedFinished(session)) return { session, event: null };
  const type: FeedResult = choice === item.right ? "fed" : "missed";
  const streak = type === "fed" ? session.streak + 1 : 0;
  const points = type === "fed" ? POINTS_PER_WORD * feedMultiplier(streak) : 0;
  return {
    session: {
      ...session,
      index: session.index + 1,
      lives: type === "fed" ? session.lives : session.lives - 1,
      streak,
      bestStreak: Math.max(session.bestStreak, streak),
      score: session.score + points,
      results: [...session.results, type],
    },
    event: { type, item, points },
  };
}
