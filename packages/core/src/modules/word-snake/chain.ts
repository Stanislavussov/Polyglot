import { areAdjacent, type SnakeBoard, tokensAt, tokensMatch } from "./board.js";
import { type SnakeToken, sameToken } from "./items.js";

/**
 * `start` — a finger lands on a cell; `enter` — a dragging finger reaches a cell;
 * `tap` — a press that never moved, the way to play without dragging.
 */
export type ChainMove = { type: "start" | "enter" | "tap"; cell: number };

export function moveChain(chain: readonly number[], move: ChainMove, size: number): number[] {
  const head = chain[chain.length - 1];
  const extends_ = head !== undefined && !chain.includes(move.cell) && areAdjacent(head, move.cell, size);
  switch (move.type) {
    case "start":
      if (move.cell === head) return [...chain];
      return extends_ ? [...chain, move.cell] : [move.cell];
    case "enter":
      if (head === undefined) return [move.cell];
      // Dragging back onto the previous cell takes the last one off, as an eraser.
      if (move.cell === chain[chain.length - 2]) return chain.slice(0, -1);
      return extends_ ? [...chain, move.cell] : [...chain];
    case "tap":
      if (move.cell === head) return chain.slice(0, -1);
      return extends_ ? [...chain, move.cell] : [move.cell];
  }
}

export type ChainVerdict = "solved" | "missed" | "pending";

const isPrefix = (part: readonly SnakeToken[], whole: readonly SnakeToken[]) =>
  part.length <= whole.length && part.every((t, i) => sameToken(t, whole[i] as SnakeToken));

/**
 * Any chain that spells the answer wins, not only the hidden path. A drag that lets go on a
 * wrong start is a miss; a tapped chain stays open until it is as long as the answer.
 */
export function judgeChain(
  board: SnakeBoard,
  chain: readonly number[],
  answer: readonly SnakeToken[],
  released: "drag" | "tap",
): ChainVerdict {
  const spelled = tokensAt(board, chain);
  if (tokensMatch(spelled, answer)) return "solved";
  if (spelled.length >= answer.length) return "missed";
  if (released === "drag" && spelled.length > 1 && !isPrefix(spelled, answer)) return "missed";
  return "pending";
}

/** The next cell to show: the hidden path's, or one continuing the learner's own right-so-far chain. */
export function hintCell(
  board: SnakeBoard,
  chain: readonly number[],
  answer: readonly SnakeToken[],
): { chain: number[]; cell: number } {
  const spelled = tokensAt(board, chain);
  const head = chain[chain.length - 1];
  const want = answer[chain.length];
  if (head !== undefined && want && isPrefix(spelled, answer)) {
    const onPath = chain.every((c, i) => c === board.path[i]);
    if (onPath) return { chain: [...chain], cell: board.path[chain.length] as number };
    const next = board.cells.findIndex(
      (t, c) => sameToken(t, want) && !chain.includes(c) && areAdjacent(head, c, board.size),
    );
    if (next >= 0) return { chain: [...chain], cell: next };
  }
  return { chain: [], cell: board.path[0] as number };
}
