import { describe, expect, it } from "vitest";
import type { SnakeBoard } from "./board.js";
import { hintCell, judgeChain, moveChain } from "./chain.js";
import { type SnakeToken, snakeTokens } from "./items.js";

const L = (value: string): SnakeToken => ({ type: "letter", value });
const T = (value: string): SnakeToken => ({ type: "tile", value });

/**
 * A fixed 5x5 board for "give up" whose hidden path is 0→1→2→3→4:
 *   G I V E UP
 *   X X X OFF X
 *   X G I V E      ← a second GIVE in row 2, with no UP touching its E
 *   X X X X X
 *   X X X X X
 */
function giveUpBoard(): SnakeBoard {
  const cells: SnakeToken[] = Array.from({ length: 25 }, () => L("X"));
  [L("G"), L("I"), L("V"), L("E"), T("up")].forEach((t, i) => {
    cells[i] = t;
  });
  cells[8] = T("off");
  [L("G"), L("I"), L("V"), L("E")].forEach((t, i) => {
    cells[11 + i] = t;
  });
  return { size: 5, cells, path: [0, 1, 2, 3, 4] };
}

const answer = snakeTokens({ answer: "give up", kind: "phrasal_verb" });

describe("moveChain", () => {
  it("grows only through touching cells while dragging", () => {
    let chain = moveChain([], { type: "start", cell: 0 }, 5);
    chain = moveChain(chain, { type: "enter", cell: 1 }, 5);
    chain = moveChain(chain, { type: "enter", cell: 3 }, 5);
    expect(chain).toEqual([0, 1]);
    chain = moveChain(chain, { type: "enter", cell: 7 }, 5);
    expect(chain).toEqual([0, 1, 7]);
  });

  it("never steps on a cell twice", () => {
    expect(moveChain([0, 1, 6], { type: "enter", cell: 0 }, 5)).toEqual([0, 1, 6]);
  });

  it("takes the last cell off when the finger slides back onto the one before", () => {
    expect(moveChain([0, 1, 2], { type: "enter", cell: 1 }, 5)).toEqual([0, 1]);
  });

  it("continues the chain from its head, and starts afresh anywhere else", () => {
    expect(moveChain([0, 1], { type: "start", cell: 1 }, 5)).toEqual([0, 1]);
    expect(moveChain([0, 1], { type: "start", cell: 2 }, 5)).toEqual([0, 1, 2]);
    expect(moveChain([0, 1], { type: "start", cell: 20 }, 5)).toEqual([20]);
  });

  it("lets a tap add the next cell, undo the head, or start over", () => {
    expect(moveChain([0], { type: "tap", cell: 1 }, 5)).toEqual([0, 1]);
    expect(moveChain([0, 1], { type: "tap", cell: 1 }, 5)).toEqual([0]);
    expect(moveChain([0, 1], { type: "tap", cell: 24 }, 5)).toEqual([24]);
  });
});

describe("judgeChain", () => {
  const board = giveUpBoard();

  it("wins when the chain spells the verb and ends on the right particle", () => {
    expect(judgeChain(board, [0, 1, 2, 3, 4], answer, "drag")).toBe("solved");
  });

  it("wins on any way through the board that spells the answer, not only the hidden one", () => {
    const alt: SnakeBoard = { ...board, cells: board.cells.map((t, i) => (i === 9 ? T("up") : t)) };
    expect(judgeChain(alt, [11, 12, 13, 14, 9], answer, "drag")).toBe("solved");
  });

  it("counts the wrong particle as a miss", () => {
    expect(judgeChain(board, [0, 1, 2, 3, 8], answer, "drag")).toBe("missed");
  });

  it("keeps a right-so-far drag open so the learner can carry on", () => {
    expect(judgeChain(board, [0, 1, 2], answer, "drag")).toBe("pending");
  });

  it("misses a drag let go on a wrong start, but lets a tapped chain grow", () => {
    expect(judgeChain(board, [5, 6], answer, "drag")).toBe("missed");
    expect(judgeChain(board, [5, 6], answer, "tap")).toBe("pending");
    expect(judgeChain(board, [5, 6, 7, 8, 9], answer, "tap")).toBe("missed");
  });

  it("does not punish a single touched cell", () => {
    expect(judgeChain(board, [20], answer, "drag")).toBe("pending");
  });
});

describe("hintCell", () => {
  const board = giveUpBoard();

  it("shows the first cell of the hidden path on an empty chain", () => {
    expect(hintCell(board, [], answer)).toEqual({ chain: [], cell: 0 });
  });

  it("shows the next cell of a chain that is right so far", () => {
    expect(hintCell(board, [0, 1], answer)).toEqual({ chain: [0, 1], cell: 2 });
  });

  it("follows the learner's own right-so-far route rather than dragging them back", () => {
    const cells = board.cells.map((t, i) => (i === 9 ? T("up") : t));
    expect(hintCell({ ...board, cells }, [11, 12], answer)).toEqual({ chain: [11, 12], cell: 13 });
  });

  it("keeps the letters that are right and drops only what went wrong after them", () => {
    expect(hintCell(board, [0, 1, 7], answer)).toEqual({ chain: [0, 1], cell: 2 });
  });

  it("never leads into a dead end when the same letter touches twice", () => {
    // Cell 6 is a V touching the lower I (12) as well, but no E follows from there.
    const cells = board.cells.map((t, i) => (i === 6 ? L("V") : i === 9 ? T("up") : t));
    expect(hintCell({ ...board, cells }, [11, 12], answer)).toEqual({ chain: [11, 12], cell: 13 });
  });

  it("starts from the beginning when nothing in the chain is right", () => {
    expect(hintCell(board, [5, 6], answer)).toEqual({ chain: [], cell: 0 });
  });

  it("restarts when the learner's route cannot be finished from where it is", () => {
    // Row 2 spells GIVE but no UP touches its E (cell 14).
    expect(hintCell(board, [11, 12, 13, 14], answer)).toEqual({ chain: [], cell: 0 });
  });
});
