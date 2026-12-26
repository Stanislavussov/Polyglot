/**
 * Spec — the plan after the level test:
 * 1. The goal is the one from the settings; a goal already reached gives way to the next level.
 * 2. More time a day brings the goal nearer, and nothing is promised for tomorrow.
 * 3. A day asks for no more cards than there are, and for none when nothing is due.
 * 4. A saved word is still to be learnt: the day asks to save some and to recall them, and with enough of them waiting
 *    it asks only to learn. Neither saving nor learning a word changes what the day asked for in the morning.
 */
import { describe, expect, it } from "vitest";
import { dayTasks, PATH_MINUTES, pathArrival, pathGoal } from "./learning-path.js";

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
  const day = { due: 50, repeated: 0, unlearnt: 0, learnt: 0, saved: 0, practiced: false, scenes: true };
  const ids = (minutes: 10 | 30 | 60, today: typeof day) => dayTasks(minutes, today).map(({ id }) => id);

  it("asks for cards, new words, learning them and practice; ten minutes leave the practice out", () => {
    expect(dayTasks(30, day)).toEqual([
      { id: "review", done: false, count: 0, target: 20 },
      { id: "words", done: false, count: 0, target: 5 },
      { id: "learn", done: false, count: 0, target: 5 },
      { id: "practice", done: false, count: 0, target: 1 },
    ]);
    expect(ids(10, day)).toEqual(["review", "words", "learn"]);
  });

  it("asks for no more cards than there are, and stays done after the last one", () => {
    expect(dayTasks(30, { ...day, due: 3 })[0]).toMatchObject({ target: 3, done: false });
    expect(dayTasks(30, { ...day, due: 0, repeated: 3 })[0]).toMatchObject({ count: 3, target: 3, done: true });
    expect(ids(30, { ...day, due: 0 })).toEqual(["words", "learn", "practice"]);
    expect(ids(30, { ...day, scenes: false })).toEqual(["review", "words", "learn"]);
  });

  it("does not count past the target", () => {
    const done = { due: 0, repeated: 99, unlearnt: 0, learnt: 99, saved: 99, practiced: true, scenes: true };
    expect(dayTasks(10, done)).toEqual([
      { id: "review", done: true, count: 10, target: 10 },
      { id: "words", done: true, count: 3, target: 3 },
      { id: "learn", done: true, count: 3, target: 3 },
    ]);
  });

  it("asks for no new words while enough of the saved ones wait to be learnt", () => {
    expect(ids(10, { ...day, unlearnt: 8 })).toContain("words");
    expect(ids(10, { ...day, unlearnt: 9 })).not.toContain("words");
    // Learning them down to two does not bring the saving back in the middle of the day.
    expect(ids(10, { ...day, unlearnt: 6, learnt: 3 })).not.toContain("words");
    // Nor does saving many at once take it away.
    expect(ids(10, { ...day, unlearnt: 20, saved: 20 })).toContain("words");
  });

  it("asks to learn no more than there is, once the saving is over", () => {
    const learn = (today: typeof day) => dayTasks(30, today).find(({ id }) => id === "learn");
    expect(learn({ ...day, saved: 5, unlearnt: 3 })).toMatchObject({ count: 0, target: 3 });
    expect(learn({ ...day, saved: 5, unlearnt: 1, learnt: 2 })).toMatchObject({ count: 2, target: 3 });
    expect(learn({ ...day, saved: 5 })).toBeUndefined();
  });
});
