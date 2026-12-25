/**
 * Spec — the plan after the level test:
 * 1. The goal is the one from the settings; a goal already reached gives way to the next level.
 * 2. More time a day brings the goal nearer, and nothing is promised for tomorrow.
 * 3. A day asks for no more cards than there are, and for none when nothing is due.
 * 4. Every level has four steps, each with a name in every interface language.
 */
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "../../shared/cefr.js";
import { getSupportedLangs, t } from "../i18n/index.js";
import { dayTasks, PATH_MINUTES, PATH_STEP_IDS, pathArrival, pathGoal, pathSteps } from "./learning-path.js";

const NOW = new Date("2026-12-25T10:00:00Z");
const A2_B1 = { from: "A2", to: "B1" } as const;

describe("the goal", () => {
  it.each([
    [A2_B1, "B2", "B2"],
    [A2_B1, "A2", "B1"],
    [{ from: null, to: "A1" }, "A1", "A1"],
    [{ from: "C1", to: null }, "B1", "C2"],
  ] as const)("from %j, wanting %s, is %s", (range, wanted, goal) => {
    expect(pathGoal(range, wanted)).toBe(goal);
  });

  it("comes nearer with more time a day", () => {
    const at = PATH_MINUTES.map((minutes) => pathArrival(A2_B1, "B1", minutes, NOW).toISOString().slice(0, 10));
    expect(at).toEqual(["2030-04-08", "2028-01-29", "2027-07-13"]);
  });
});

describe("a day", () => {
  const day = { due: 50, reviewed: 0, saved: 0, practiced: false };

  it("asks for cards, words and practice; ten minutes leave the practice out", () => {
    expect(dayTasks(30, day)).toEqual([
      { id: "review", done: false, count: 0, target: 20 },
      { id: "words", done: false, count: 0, target: 5 },
      { id: "practice", done: false, count: 0, target: 1 },
    ]);
    expect(dayTasks(10, day).map(({ id }) => id)).toEqual(["review", "words"]);
  });

  it("asks for no more cards than there are, and stays done after the last one", () => {
    expect(dayTasks(30, { ...day, due: 3 })[0]).toMatchObject({ target: 3, done: false });
    expect(dayTasks(30, { ...day, due: 0, reviewed: 3 })[0]).toMatchObject({ count: 3, target: 3, done: true });
    expect(dayTasks(30, { ...day, due: 0 }).map(({ id }) => id)).toEqual(["words", "practice"]);
  });

  it("does not count past the target", () => {
    expect(dayTasks(10, { due: 0, reviewed: 99, saved: 99, practiced: true })).toEqual([
      { id: "review", done: true, count: 10, target: 10 },
      { id: "words", done: true, count: 3, target: 3 },
    ]);
  });
});

describe("the steps", () => {
  it("are four for a level, with a name in every language", () => {
    for (const level of CEFR_LEVELS) expect(pathSteps(level)).toHaveLength(4);
    expect(new Set(PATH_STEP_IDS).size).toBe(24);
    for (const lang of getSupportedLangs()) {
      for (const id of PATH_STEP_IDS) {
        const key = `web.path.step.${id}`;
        expect(t(key as Parameters<typeof t>[0], lang)).not.toBe(key);
      }
    }
  });
});
