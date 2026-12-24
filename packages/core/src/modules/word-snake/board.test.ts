import { describe, expect, it } from "vitest";
import { areAdjacent, buildBoard, decoyTiles, neighbours, seededRandom, tokensAt, tokensMatch } from "./board.js";
import { snakeItemKind, snakeTokens } from "./items.js";

const tokensOf = (answer: string, lang = "en") => snakeTokens({ answer, kind: snakeItemKind(answer, lang) });

const ANSWERS = ["weather", "give up", "break the ice", "get along", "neighbour", "take a nap", "the house"];
const SEEDS = Array.from({ length: 40 }, (_, i) => `seed-${i}`);

function boardFor(answer: string, seed: string, decoys = 2) {
  const tokens = tokensOf(answer);
  const rng = seededRandom(seed);
  return {
    tokens,
    board: buildBoard({
      answer: tokens,
      decoys: decoyTiles(tokens, decoys, [], "en", rng),
      fillLetters: ["E", "T", "A", "O"],
      rng,
    }),
  };
}

describe("neighbours", () => {
  it("lets the snake turn eight ways in the middle and fewer at the edges", () => {
    expect(neighbours(12, 5)).toHaveLength(8);
    expect(neighbours(0, 5).sort((a, b) => a - b)).toEqual([1, 5, 6]);
    expect(areAdjacent(0, 6, 5)).toBe(true);
    expect(areAdjacent(4, 5, 5)).toBe(false);
  });
});

describe("buildBoard", () => {
  it("always hides the answer along a chain of touching, never repeated cells", () => {
    for (const answer of ANSWERS) {
      for (const seed of SEEDS) {
        const { tokens, board } = boardFor(answer, seed);
        expect(tokensMatch(tokensAt(board, board.path), tokens)).toBe(true);
        expect(new Set(board.path).size).toBe(board.path.length);
        for (let i = 1; i < board.path.length; i++) {
          expect(areAdjacent(board.path[i - 1] as number, board.path[i] as number, board.size)).toBe(true);
        }
      }
    }
  });

  it("turns diagonally now and then, and never on a straight board", () => {
    const diagonalShare = (straight: boolean) => {
      const steps = SEEDS.flatMap((seed) => {
        const answer = tokensOf("neighbour");
        const { path } = buildBoard({ answer, decoys: [], fillLetters: ["E"], rng: seededRandom(seed), straight });
        return path.slice(1).map((cell, i) => Math.abs(cell - (path[i] as number)));
      });
      return steps.filter((step) => step === 4 || step === 6).length / steps.length;
    };
    expect(diagonalShare(false)).toBeGreaterThan(0.1);
    expect(diagonalShare(false)).toBeLessThan(0.35);
    expect(diagonalShare(true)).toBe(0);
  });

  it("fills every cell of the 5x5 board", () => {
    const { board } = boardFor("weather", "fill");
    expect(board.cells).toHaveLength(25);
    expect(board.cells.every((t) => t.value.length > 0)).toBe(true);
  });

  it("lays as many wrong tiles as the level asks, none of them part of the answer", () => {
    for (const seed of SEEDS) {
      const { board } = boardFor("give up", seed, 2);
      const tiles = board.cells.filter((t) => t.type === "tile").map((t) => t.value);
      expect(tiles.filter((v) => v === "up")).toHaveLength(1);
      expect(tiles).toHaveLength(3);
    }
  });

  it("puts a wrong particle right beside the verb, so the particle is a real choice", () => {
    for (const seed of SEEDS) {
      const { board } = boardFor("give up", seed, 2);
      const lastLetter = board.path[3] as number;
      const near = neighbours(lastLetter, board.size).map((c) => board.cells[c]);
      expect(near.some((t) => t?.type === "tile" && t.value !== "up")).toBe(true);
    }
  });

  it("puts another article beside the noun when the phrase opens with one", () => {
    const answer = tokensOf("das Haus", "de");
    for (const seed of SEEDS) {
      const rng = seededRandom(seed);
      const decoys = decoyTiles(answer, 2, ["die", "der"], "de", rng);
      const board = buildBoard({ answer, decoys, fillLetters: ["E"], rng });
      const near = neighbours(board.path[1] as number, board.size).map((c) => board.cells[c]);
      expect(near.some((t) => t?.type === "tile" && t.value !== "das")).toBe(true);
    }
  });

  it("deals the same board for the same seed and a different one for another", () => {
    expect(boardFor("weather", "2026-12-21").board).toEqual(boardFor("weather", "2026-12-21").board);
    expect(boardFor("weather", "2026-12-21").board).not.toEqual(boardFor("weather", "2026-12-22").board);
  });
});

describe("decoyTiles", () => {
  it("never offers the answer's own words or tiles too long to read", () => {
    const tokens = tokensOf("look after");
    const decoys = decoyTiles(tokens, 20, ["throughout"], "en", seededRandom("x"));
    const values = decoys.map((t) => t.value);
    expect(values).not.toContain("after");
    expect(values).not.toContain("throughout");
    expect(values.every((v) => v.length <= 6)).toBe(true);
  });

  it("borrows other phrases' words outside English and offers none when there are none", () => {
    const tokens = tokensOf("mettre la table", "fr");
    expect(decoyTiles(tokens, 2, ["le", "table"], "fr", seededRandom("x")).map((t) => t.value)).toEqual(["le"]);
    expect(decoyTiles(tokens, 2, [], "fr", seededRandom("x"))).toEqual([]);
  });
});
