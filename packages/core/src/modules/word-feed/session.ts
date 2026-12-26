export interface FeedOption {
  text: string;
  /**
   * What this option means, in the learner's native language: said when it was the wrong one. Asked by ear, the sweet
   * itself is in that language, and this is the word it belongs to.
   */
  meaning: string;
  lang: string;
}

/** One order of the monster: feed it `clue` said in `lang`, or, `byEar`, what `answer` means when it is heard. */
export interface FeedItem {
  /** The dictionary entry the word came from; null for a ready-made word that is not saved. */
  entryId: number | null;
  /** The ready-made word the item came from (`StarterWord.id`). */
  starterId?: string;
  answer: string;
  clue: string;
  clueLang?: string;
  lang: string;
  /** Up for review now. Picking one of three is weak evidence, so only a due word is graded for a right or a late answer. */
  due: boolean;
  /** Missed earlier in this game and asked once more, never as due: its schedule has already had its answer. */
  returned?: boolean;
  /** "Word snake" could deal it too: a miss may be offered there. Absent in a game dealt by an older server. */
  elsewhere?: boolean;
  /** The word is said and the options are meanings, instead of the other way round. */
  byEar?: boolean;
  options: FeedOption[];
  /** Index of the right option. */
  right: number;
}

export type FeedResult = "fed" | "missed";

/** Plain JSON: the server deals it, the browser plays it. */
export interface FeedSession {
  items: FeedItem[];
  index: number;
  /** The learner's own choice: the third miss ends the level. Without it a miss costs a star, never the game. */
  threeLives: boolean;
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

/** The most stars a level gives, and as many lives when it is played with them. */
export const FEED_STARS = 3;
const FIRST_GOAL = 8;
const BIGGEST_GOAL = 12;
const SLOWEST_FALL_SECONDS = 10;
const FASTEST_START_SECONDS = 6;
const FASTEST_FALL_SECONDS = 4.5;
const SECONDS_PER_LEVEL = 0.5;
const SPEED_UP = 0.96;

export function createFeedSession(items: readonly FeedItem[], level = 1, threeLives = false): FeedSession {
  // Few words dealt must still leave room for the misses three lives allow, or the level could not be passed.
  const reachable = Math.max(1, items.length - (FEED_STARS - 1));
  const goal = Math.min(FIRST_GOAL + level - 1, BIGGEST_GOAL, reachable);
  return { items: [...items], index: 0, threeLives, streak: 0, level, goal, results: [] };
}

export const feedEaten = (session: FeedSession): number => session.results.filter((result) => result === "fed").length;

/** What the misses have left of the three: stars, the last of which stays, or lives, which do run out. */
export function feedStarsLeft({ results, threeLives }: FeedSession): number {
  const misses = results.filter((result) => result === "missed").length;
  return Math.max(FEED_STARS - misses, threeLives ? 0 : 1);
}

export const feedWon = (session: FeedSession): boolean =>
  feedStarsLeft(session) > 0 && feedEaten(session) >= session.goal;

/** None while the monster is hungry. */
export const feedStars = (session: FeedSession): number => (feedWon(session) ? feedStarsLeft(session) : 0);

export function feedFinished(session: FeedSession): boolean {
  return feedStarsLeft(session) === 0 || feedWon(session) || session.index >= session.items.length;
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
      items:
        type === "missed" && !item.returned
          ? [...session.items, { ...item, due: false, returned: true }]
          : session.items,
      index: session.index + 1,
      streak: type === "fed" ? session.streak + 1 : 0,
      results: [...session.results, type],
    },
    event: { type, item },
  };
}
