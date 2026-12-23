import { areAdjacent, neighbours, type SnakeBoard, tokensAt, tokensMatch } from "./board.js";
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

/** A way through the board that spells the whole answer from the chain on, or null when it leads nowhere. */
function completeChain(
  board: SnakeBoard,
  chain: readonly number[],
  answer: readonly SnakeToken[],
): readonly number[] | null {
  if (chain.length === answer.length) return chain;
  const head = chain[chain.length - 1];
  const want = answer[chain.length] as SnakeToken;
  if (head === undefined) return board.path;
  for (const next of neighbours(head, board.size)) {
    if (chain.includes(next) || !sameToken(board.cells[next] as SnakeToken, want)) continue;
    const whole = completeChain(board, [...chain, next], answer);
    if (whole) return whole;
  }
  return null;
}

/**
 * The next cell to show, and the part of the learner's chain it continues: every letter that can still
 * become the answer stays, so asking for help never costs work that was right.
 */
export function hintCell(
  board: SnakeBoard,
  chain: readonly number[],
  answer: readonly SnakeToken[],
): { chain: number[]; cell: number } {
  for (let length = Math.min(chain.length, answer.length - 1); length > 0; length--) {
    const kept = chain.slice(0, length);
    if (!isPrefix(tokensAt(board, kept), answer)) continue;
    const onPath = kept.every((c, i) => c === board.path[i]);
    const whole = onPath ? board.path : completeChain(board, kept, answer);
    if (whole) return { chain: kept, cell: whole[length] as number };
  }
  return { chain: [], cell: board.path[0] as number };
}
