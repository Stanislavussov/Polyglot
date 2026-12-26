/**
 * Spec — where the learner stands in the picture of the climb:
 * 1. Always between the mark of the level behind and the one ahead, higher with every step ticked.
 * 2. All steps ticked is not the level reached: only the test says so.
 * 3. A goal has its flag on the mark of its level.
 */
import { describe, expect, it } from "vitest";
import { CLIMB_MARKS, climbPosition, markOf } from "./climb";
import { GOAL_LEVELS } from "./learning-langs";

describe("the climb", () => {
  it.each(GOAL_LEVELS)("on the way to %s climbs with every step and stays below the mark", (level) => {
    const heights = [0, 1, 2, 3, 4].map((done) => climbPosition(level, done, 4).at[1]);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
    expect(new Set(heights).size).toBe(5);
    expect(heights[4]).toBeGreaterThan(markOf(level)[1]);
    const behind = GOAL_LEVELS[GOAL_LEVELS.indexOf(level) - 1];
    if (behind) expect(heights[0]).toBeLessThan(markOf(behind)[1]);
  });

  it("ends the passed part of the way where the learner stands", () => {
    for (const done of [0, 4]) {
      const { at, passed } = climbPosition("B1", done, 4);
      expect(passed.endsWith(at.join(" "))).toBe(true);
    }
  });

  it("has a mark for every goal", () => {
    expect(CLIMB_MARKS.map(({ level }) => level)).toEqual(GOAL_LEVELS);
  });
});
