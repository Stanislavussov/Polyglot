/**
 * Spec — the plan after the level test:
 * 1. The goal is the one from the settings; a goal already reached gives way to the next level.
 * 2. More time a day brings the goal nearer, and nothing is promised for tomorrow.
 * 3. A day asks for no more cards than there are, and for none when nothing is due.
 * 4. Saved words are to be learned too: as many as the day asks to save, but no more than a game can ask. Saved ones no
 *    game can ask are not asked for.
 * 5. With more than two days of cards waiting, only half of the new words are asked for.
 * 6. Practice starts with what was not done for the longest time; enough mistakes to come back to are one of the ways.
 * 7. Every level has four steps, each with a name in every interface language.
 */
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "../../shared/cefr.js";
import { getSupportedLangs, t } from "../i18n/index.js";
import {
  dayTasks,
  hasBacklog,
  PATH_MINUTES,
  PATH_STEP_IDS,
  pathArrival,
  pathGoal,
  pathSteps,
  practiceToday,
} from "./learning-path.js";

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
  const day = { due: 30, reviewed: 0, saved: 0, fresh: 0, learned: 0, practiced: false };

  it("asks for cards, words, learning them and practice; ten minutes leave the practice out", () => {
    expect(dayTasks(30, day)).toEqual([
      { id: "review", done: false, count: 0, target: 20 },
      { id: "words", done: false, count: 0, target: 5 },
      { id: "learn", done: false, count: 0, target: 5 },
      { id: "practice", done: false, count: 0, target: 1 },
    ]);
    expect(dayTasks(10, { ...day, due: 10 }).map(({ id }) => id)).toEqual(["review", "words", "learn"]);
  });

  it("asks for no more cards than there are, and stays done after the last one", () => {
    expect(dayTasks(30, { ...day, due: 3 })[0]).toMatchObject({ target: 3, done: false });
    expect(dayTasks(30, { ...day, due: 0, reviewed: 3 })[0]).toMatchObject({ count: 3, target: 3, done: true });
    expect(dayTasks(30, { ...day, due: 0 }).map(({ id }) => id)).toEqual(["words", "learn", "practice"]);
  });

  it("does not count past the target", () => {
    expect(dayTasks(10, { due: 0, reviewed: 15, saved: 99, fresh: 99, learned: 99, practiced: true })).toEqual([
      { id: "review", done: true, count: 10, target: 10 },
      { id: "words", done: true, count: 3, target: 3 },
      { id: "learn", done: true, count: 3, target: 3 },
    ]);
  });

  it.each([
    ["none saved yet", { fresh: 0 }, { done: false, target: 5 }],
    ["fewer than the day asks for", { fresh: 2, learned: 1 }, { done: false, count: 1, target: 2 }],
    ["all of the few there are", { fresh: 2, learned: 2 }, { done: true }],
    ["saved, and not one a game can ask", { saved: 5, fresh: 0 }, undefined],
  ])("to learn: %s", (_, today, task) => {
    const learn = dayTasks(30, { ...day, ...today }).find(({ id }) => id === "learn");
    if (task) expect(learn).toMatchObject(task);
    else expect(learn).toBeUndefined();
  });

  it("asks for fewer new words while too many cards wait, however many of them are done", () => {
    const words = (due: number, reviewed: number) =>
      dayTasks(30, { ...day, due, reviewed }).flatMap(({ id, target }) => (id === "words" ? target : []));
    expect(words(40, 0)).toEqual([5]);
    expect(words(41, 0)).toEqual([3]);
    expect(words(21, 20)).toEqual([3]);
    expect(hasBacklog(30, { due: 21, reviewed: 20 })).toBe(true);
    expect(hasBacklog(60, { due: 21, reviewed: 20 })).toBe(false);
  });

  it("asks for less or more after a look at the progress, never for more on top of a backlog", () => {
    const targets = (load: "lighter" | "more", due = 30) =>
      dayTasks(30, { ...day, due }, load).map(({ id, target }) => `${id} ${target}`);
    expect(targets("lighter")).toEqual(["review 10", "words 3", "learn 3", "practice 1"]);
    expect(targets("more")).toEqual(["review 30", "words 8", "learn 8", "practice 1"]);
    expect(targets("more", 90).slice(0, 2)).toEqual(["review 20", "words 3"]);
  });
});

describe("the practice of the day", () => {
  const step = { id: "B1-1", practice: ["mentor", "grammar"] } as const;
  const on = (day: number) => new Date(Date.UTC(2026, 11, day));
  const today = (done: [string, Date][], dueMistakes = 0, focus: "pick" | null = null) =>
    practiceToday(step, { lastDone: new Map(done), dueMistakes, focus, yesterday: on(25) });

  it("begins with what helps most now, though not two days running", () => {
    expect(today([], 0, "pick")).toEqual(["pick", "mentor", "grammar"]);
    expect(today([["pick", on(24)]], 0, "pick")[0]).toBe("pick");
    expect(today([["pick", on(25)]], 0, "pick")).toEqual(["mentor", "grammar", "pick"]);
  });

  it("starts with what was left aside the longest", () => {
    expect(today([])).toEqual(["mentor", "grammar"]);
    expect(today([["mentor", on(20)]])).toEqual(["grammar", "mentor"]);
    expect(
      today([
        ["mentor", on(20)],
        ["grammar", on(22)],
      ]),
    ).toEqual(["mentor", "grammar"]);
  });

  it("has the learner's own mistakes among the ways once there are enough of them", () => {
    expect(today([["mentor", on(20)]], 4)).not.toContain("mistakes");
    expect(
      today(
        [
          ["mentor", on(20)],
          ["grammar", on(22)],
        ],
        5,
      ),
    ).toEqual(["mistakes", "mentor", "grammar"]);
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
