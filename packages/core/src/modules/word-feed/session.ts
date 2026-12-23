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
  level: number;
  /** Words that fill the monster up: the level is passed with the last of them. */
  goal: number;
  results: FeedResult[];
}

export interface FeedEvent {
  type: FeedResult;
  item: FeedItem;
}

export const FEED_LIVES = 3;
const FIRST_GOAL = 8;
const BIGGEST_GOAL = 12;
const SLOWEST_FALL_SECONDS = 10;
const FASTEST_START_SECONDS = 6;
const FASTEST_FALL_SECONDS = 4.5;
const SECONDS_PER_LEVEL = 0.5;
const SPEED_UP = 0.96;

export function createFeedSession(items: readonly FeedItem[], level = 1): FeedSession {
  // Few words dealt must still leave room for the misses the lives allow, or the level could not be passed.
  const reachable = Math.max(1, items.length - (FEED_LIVES - 1));
  const goal = Math.min(FIRST_GOAL + level - 1, BIGGEST_GOAL, reachable);
  return { items: [...items], index: 0, lives: FEED_LIVES, streak: 0, level, goal, results: [] };
}

export const feedEaten = (session: FeedSession): number => session.results.filter((result) => result === "fed").length;

export const feedWon = (session: FeedSession): boolean => session.lives > 0 && feedEaten(session) >= session.goal;

/** Three for a level without a miss, one less for each; none while the monster is hungry. */
export const feedStars = (session: FeedSession): number => (feedWon(session) ? session.lives : 0);

export function feedFinished(session: FeedSession): boolean {
  return session.lives <= 0 || feedWon(session) || session.index >= session.items.length;
}

/** How long the options take to reach the ground: a higher level starts faster, and so does every next word eaten. */
export function feedFallSeconds(session: FeedSession): number {
  const start = Math.max(FASTEST_START_SECONDS, SLOWEST_FALL_SECONDS - SECONDS_PER_LEVEL * (session.level - 1));
  return Math.max(FASTEST_FALL_SECONDS, start * SPEED_UP ** feedEaten(session));
}

/** `choice` is the option given to the monster, or null when the right one hit the ground. */
export function playFeed(
  session: FeedSession,
  choice: number | null,
): { session: FeedSession; event: FeedEvent | null } {
  const item = session.items[session.index];
  if (!item || feedFinished(session)) return { session, event: null };
  const type: FeedResult = choice === item.right ? "fed" : "missed";
  return {
    session: {
      ...session,
      index: session.index + 1,
      lives: type === "fed" ? session.lives : session.lives - 1,
      streak: type === "fed" ? session.streak + 1 : 0,
      results: [...session.results, type],
    },
    event: { type, item },
  };
}
