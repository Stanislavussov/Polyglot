import { RUN_LEVELS } from "@polyglot/core/run-phrases";
import { PAIR_LEVELS } from "@polyglot/core/slope-pairs";
import { describe, expect, it } from "vitest";
import { gameLevel } from "./game-level";

describe("the level a game opens at", () => {
  it("is the one the learner set, a beginner's too", () => {
    for (const levels of [RUN_LEVELS, PAIR_LEVELS])
      for (const level of ["A1", "A2", "B1", "B2"]) expect(gameLevel(levels, level)).toBe(level);
  });

  it("is the game's highest for whoever is above it, and B1 when nothing is set", () => {
    expect(gameLevel(RUN_LEVELS, "C2")).toBe("C1");
    expect(gameLevel(PAIR_LEVELS, "C1")).toBe("B2");
    expect(gameLevel(RUN_LEVELS)).toBe("B1");
  });
});
