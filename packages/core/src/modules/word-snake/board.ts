import { ENGLISH_PARTICLES, type SnakeToken, sameToken } from "./items.js";

export interface SnakeBoard {
  size: number;
  cells: SnakeToken[];
  /** One way through the board that spells the answer; the hint follows it. */
  path: number[];
}

export type Random = () => number;

/** The same seed always deals the same boards, so reopening today's game shows today's puzzle again. */
export function seededRandom(seed: string): Random {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(items: readonly T[], rng: Random): T => items[Math.floor(rng() * items.length)] as T;

export function shuffled<T>(items: readonly T[], rng: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Diagonals count: a snake may turn any of eight ways. */
export function neighbours(cell: number, size: number): number[] {
  const row = Math.floor(cell / size);
  const col = cell % size;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = row + dr;
      const c = col + dc;
      if ((dr || dc) && r >= 0 && r < size && c >= 0 && c < size) out.push(r * size + c);
    }
  }
  return out;
}

export const areAdjacent = (a: number, b: number, size: number): boolean => neighbours(a, size).includes(b);

const isDiagonal = (a: number, b: number, size: number): boolean =>
  a % size !== b % size && Math.floor(a / size) !== Math.floor(b / size);

/** How likely a diagonal step is beside a straight one: a finger follows a mostly straight snake more easily. */
const DIAGONAL_WEIGHT = 0.4;

/** The cells to try next in random order, the likelier ones tending to come first. */
function nextSteps(cell: number, size: number, diagonalWeight: number, rng: Random): number[] {
  return neighbours(cell, size)
    .map((next) => ({ next, weight: isDiagonal(cell, next, size) ? diagonalWeight : 1 }))
    .filter(({ weight }) => weight > 0)
    .map(({ next, weight }) => ({ next, rank: rng() ** (1 / weight) }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ next }) => next);
}

function walk(length: number, size: number, diagonalWeight: number, rng: Random): number[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const path = [Math.floor(rng() * size * size)];
    const extend = (): boolean => {
      if (path.length === length) return true;
      for (const next of nextSteps(path[path.length - 1] as number, size, diagonalWeight, rng)) {
        if (path.includes(next)) continue;
        path.push(next);
        if (extend()) return true;
        path.pop();
      }
      return false;
    };
    if (extend()) return path;
  }
  throw new Error(`No path of ${length} cells fits a ${size}x${size} board`);
}

const MAX_DECOY_LETTERS = 6;

/**
 * Wrong whole-word tiles. English draws on particles, so a phrasal verb's particle is a real
 * choice; other languages borrow the whole-word tiles of the session's other phrases (another article, say).
 */
export function decoyTiles(
  answer: readonly SnakeToken[],
  count: number,
  pool: readonly string[],
  languageCode: string,
  rng: Random,
): SnakeToken[] {
  const own = new Set(answer.filter((t) => t.type === "tile").map((t) => t.value.toLowerCase()));
  const source = languageCode === "en" ? [...ENGLISH_PARTICLES, ...pool] : pool;
  // "Die" and "die" from two phrases are one word: side by side they would only confuse.
  const candidates = [...new Map(source.map((w) => [w.toLowerCase(), w])).entries()]
    .filter(([key, w]) => !own.has(key) && Array.from(w).length <= MAX_DECOY_LETTERS)
    .map(([, w]) => w);
  return shuffled(candidates, rng)
    .slice(0, count)
    .map((value) => ({ type: "tile", value }));
}

export interface BuildBoardInput {
  answer: readonly SnakeToken[];
  decoys: readonly SnakeToken[];
  /** Letters for the empty cells; the answer's own letters are mixed in so it is not the only familiar run. */
  fillLetters: readonly string[];
  rng: Random;
  size?: number;
  /** No diagonal steps at all. */
  straight?: boolean;
}

export function buildBoard({
  answer,
  decoys,
  fillLetters,
  rng,
  size = 5,
  straight = false,
}: BuildBoardInput): SnakeBoard {
  const diagonalWeight = straight ? 0 : DIAGONAL_WEIGHT;
  const firstTile = answer.findIndex((t) => t.type === "tile");
  // The letter touching the first tile: the one before it, or after it when the phrase opens with a tile ("das Haus").
  const anchorStep = firstTile > 0 ? firstTile - 1 : 1;
  const roomForTrap = (p: number[]) =>
    firstTile < 0 || !decoys.length || neighbours(p[anchorStep] as number, size).some((c) => !p.includes(c));
  let path = walk(answer.length, size, diagonalWeight, rng);
  // A path that curls round that letter leaves no cell beside it for the wrong tile.
  for (let retry = 0; retry < 50 && !roomForTrap(path); retry++) path = walk(answer.length, size, diagonalWeight, rng);
  const cells: (SnakeToken | null)[] = Array(size * size).fill(null);
  path.forEach((cell, i) => {
    cells[cell] = answer[i] as SnakeToken;
  });
  const free = () => cells.flatMap((t, i) => (t ? [] : [i]));
  // The first decoy sits where the right tile is chosen, so the choice is real.
  decoys.forEach((decoy, i) => {
    const anchor = firstTile >= 0 ? path[anchorStep] : undefined;
    const near = i === 0 && anchor !== undefined ? neighbours(anchor, size).filter((c) => !cells[c]) : [];
    const spots = near.length ? near : free();
    if (spots.length) cells[pick(spots, rng)] = decoy;
  });
  const ownLetters = answer.filter((t) => t.type === "letter").map((t) => t.value);
  const letters = fillLetters.length ? fillLetters : ownLetters;
  for (const cell of free()) {
    cells[cell] = {
      type: "letter",
      value: rng() < 0.35 && ownLetters.length ? pick(ownLetters, rng) : pick(letters, rng),
    };
  }
  return { size, cells: cells as SnakeToken[], path };
}

export function tokensAt(board: SnakeBoard, cells: readonly number[]): SnakeToken[] {
  return cells.map((c) => board.cells[c] as SnakeToken);
}

export const tokensMatch = (a: readonly SnakeToken[], b: readonly SnakeToken[]): boolean =>
  a.length === b.length && a.every((t, i) => sameToken(t, b[i] as SnakeToken));
