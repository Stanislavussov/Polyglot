import { buildBoard, decoyTiles, type SnakeBoard, seededRandom } from "./board.js";
import { type ChainMove, hintCell, judgeChain, moveChain } from "./chain.js";
import { type SnakeItem, snakeDifficulty, snakeTokens } from "./items.js";
import { WARM_UP_WORDS } from "./warm-up.js";

export { type SnakeItem, spelledText } from "./items.js";

/** Every studied language in one game: only when the learner asks for it. */
export const ALL_LANGUAGES = "all";

export type SnakeResult = "solved" | "helped" | "skipped";

/** Plain JSON, so a game can be kept in a session store and resumed. */
export interface SnakeSession {
  seed: string;
  /** The one language of the game, or `ALL_LANGUAGES`; `snakeItemLang` tells a word's own. */
  languageCode: string;
  level: string;
  items: SnakeItem[];
  index: number;
  /** null once every item is played. */
  board: SnakeBoard | null;
  chain: number[];
  hint: number | null;
  misses: number;
  hinted: boolean;
  /** Whether a hint was asked for by the button; absent in a game kept from an older page. */
  asked?: boolean;
  results: SnakeResult[];
  score: number;
  /** Items solved in a row with no miss and no hint. */
  streak: number;
}

export type SnakeAction = ChainMove | { type: "release" } | { type: "clear" } | { type: "hint" } | { type: "skip" };

export type SnakeEvent =
  | { type: "solved"; item: SnakeItem; result: SnakeResult; practice: boolean; points: number; path: number[] }
  | { type: "missed"; autoHint: boolean }
  | { type: "skipped"; item: SnakeItem; practice: boolean; path: number[] }
  | { type: "finished" };

export const POINTS_PER_ITEM = 10;

export interface CreateSnakeSessionInput {
  items: SnakeItem[];
  seed: string;
  languageCode: string;
  level: string;
}

export const snakeItemLang = (game: Pick<SnakeSession, "languageCode">, item: SnakeItem): string =>
  item.lang ?? game.languageCode;

/**
 * Ahead of its time a word is not marked down for a skip, nor for a hint that came by itself: weeks of interval would go
 * for a word the schedule had not asked about. An unknown `due` counts as not due: a due word left alone only stays due.
 */
const onlyPractice = (item: SnakeItem, result: SnakeResult, asked = false): boolean =>
  !item.due && (result === "skipped" || (result === "helped" && !asked));

const difficultyOf = (game: Pick<SnakeSession, "level">, item: SnakeItem) => snakeDifficulty(item.level ?? game.level);

function boardFor(session: Pick<SnakeSession, "items" | "seed" | "languageCode" | "level">, index: number): SnakeBoard {
  const item = session.items[index] as SnakeItem;
  const answer = snakeTokens(item);
  const rng = seededRandom(`${session.seed}#${index}`);
  const lang = snakeItemLang(session, item);
  // Only words of the same language: a mixed game must not lay a Czech letter or word into an English board.
  const others = session.items
    .filter((other, i) => i !== index && snakeItemLang(session, other) === lang)
    .map((other) => snakeTokens(other));
  const tilePool = others.flatMap((tokens) => tokens.filter((t) => t.type === "tile").map((t) => t.value));
  // Letters of the other words too, so filler looks like the language being learned whatever its script.
  const fillLetters = [answer, ...others].flatMap((tokens) =>
    tokens.filter((t) => t.type === "letter").map((t) => t.value),
  );
  const warmUp = index < WARM_UP_WORDS;
  const decoys = decoyTiles(answer, warmUp ? 0 : difficultyOf(session, item).decoys, tilePool, lang, rng);
  return buildBoard({ answer, decoys, fillLetters, rng, straight: warmUp });
}

export function createSnakeSession(input: CreateSnakeSessionInput): SnakeSession {
  const base = { ...input, items: [...input.items] };
  return {
    ...base,
    index: 0,
    board: base.items.length ? boardFor(base, 0) : null,
    chain: [],
    hint: null,
    misses: 0,
    hinted: false,
    results: [],
    score: 0,
    streak: 0,
  };
}

function advance(session: SnakeSession, result: SnakeResult, events: SnakeEvent[]): SnakeSession {
  const index = session.index + 1;
  const done = index >= session.items.length;
  if (done) events.push({ type: "finished" });
  return {
    ...session,
    index,
    board: done ? null : boardFor(session, index),
    chain: [],
    hint: null,
    misses: 0,
    hinted: false,
    asked: false,
    results: [...session.results, result],
  };
}

function settle(session: SnakeSession, released: "drag" | "tap", events: SnakeEvent[]): SnakeSession {
  const board = session.board as SnakeBoard;
  const item = session.items[session.index] as SnakeItem;
  const answer = snakeTokens(item);
  const verdict = judgeChain(board, session.chain, answer, released);
  if (verdict === "solved") {
    const clean = !session.hinted && session.misses === 0;
    const streak = clean ? session.streak + 1 : 0;
    const points = POINTS_PER_ITEM * Math.max(1, streak);
    const result: SnakeResult = session.hinted ? "helped" : "solved";
    const practice = onlyPractice(item, result, session.asked);
    events.push({ type: "solved", item, result, practice, points, path: [...session.chain] });
    return advance({ ...session, streak, score: session.score + points }, result, events);
  }
  if (verdict === "missed") {
    const misses = session.misses + 1;
    const autoHint = misses >= difficultyOf(session, item).autoHintAfterMisses;
    events.push({ type: "missed", autoHint });
    const missed = { ...session, misses, streak: 0, chain: [], hint: null };
    if (!autoHint) return missed;
    const { chain, cell } = hintCell(board, session.chain, answer);
    return { ...missed, hinted: true, chain, hint: cell };
  }
  return session;
}

export function playSnake(session: SnakeSession, action: SnakeAction): { session: SnakeSession; events: SnakeEvent[] } {
  const events: SnakeEvent[] = [];
  const board = session.board;
  if (!board) return { session, events };
  const item = session.items[session.index] as SnakeItem;

  switch (action.type) {
    case "start":
    case "enter":
    case "tap": {
      const chain = moveChain(session.chain, action, board.size);
      const moved = chain.length !== session.chain.length || chain.some((c, i) => c !== session.chain[i]);
      const next = { ...session, chain, hint: moved ? null : session.hint };
      return { session: action.type === "tap" ? settle(next, "tap", events) : next, events };
    }
    case "release":
      return { session: settle(session, "drag", events), events };
    case "clear":
      return { session: { ...session, chain: [], hint: null }, events };
    case "hint": {
      const answer = snakeTokens(item);
      const shown = hintCell(board, session.chain, answer);
      const helped = { ...session, chain: shown.chain, hint: shown.cell, hinted: true, asked: true, streak: 0 };
      const alreadyShown = session.hint === shown.cell && session.chain.length === shown.chain.length;
      if (!alreadyShown) return { session: helped, events };
      // Asked again with the tile already shown: it takes its place, so every press helps further.
      const chain = [...shown.chain, shown.cell];
      if (chain.length === answer.length) return { session: settle({ ...helped, chain }, "tap", events), events };
      return { session: { ...helped, chain, hint: hintCell(board, chain, answer).cell }, events };
    }
    case "skip": {
      events.push({ type: "skipped", item, practice: onlyPractice(item, "skipped"), path: [...board.path] });
      return { session: advance({ ...session, streak: 0 }, "skipped", events), events };
    }
  }
}

export interface SnakeSummary {
  total: number;
  solved: number;
  helped: number;
  skipped: number;
  score: number;
}

export function snakeSummary(session: SnakeSession): SnakeSummary {
  const count = (r: SnakeResult) => session.results.filter((x) => x === r).length;
  return {
    total: session.items.length,
    solved: count("solved"),
    helped: count("helped"),
    skipped: count("skipped"),
    score: session.score,
  };
}
