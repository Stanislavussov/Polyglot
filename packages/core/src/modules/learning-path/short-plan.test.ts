/**
 * Spec — a short route of 7, 14 or 30 days:
 * 1. It counts days of study from the day it began, in a row or not: a day missed takes nothing away.
 * 2. It is over once the last day has nothing left to do, not at the first word of that day; the next morning at the latest.
 * 3. What stands ahead is told by the parts of the level its days reach, a skill a day; what is done already is left out.
 */
import { describe, expect, it } from "vitest";
import { aheadIn, isShortPlan, shortPlanDay } from "./short-plan.js";

const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}`;
const at = (today: number, studied: number[], todayDone = false) =>
  shortPlanDay(7, { from: day(5), today: day(today), studied: studied.map(day), todayDone });

describe("the day of a short route", () => {
  it("begins with the first, whatever was studied before it", () => {
    expect(at(5, [1, 2, 3, 4])).toEqual({ day: 1, over: false });
    expect(at(5, [5])).toEqual({ day: 1, over: false });
  });

  it("goes on after days missed", () => {
    expect(at(6, [5])).toEqual({ day: 2, over: false });
    expect(at(20, [5, 9])).toEqual({ day: 3, over: false });
    expect(at(20, [5, 9, 9, 20])).toEqual({ day: 3, over: false });
  });

  it("ends with the last day done, or the day after it", () => {
    const six = [5, 6, 7, 8, 9, 10];
    expect(at(11, [...six, 11])).toEqual({ day: 7, over: false });
    expect(at(11, [...six, 11], true)).toEqual({ day: 7, over: true });
    expect(at(12, [...six, 11])).toEqual({ day: 7, over: true });
    expect(at(6, [5], true)).toEqual({ day: 2, over: false });
  });

  it("has only the lengths offered", () => {
    expect([7, 14, 30].every(isShortPlan)).toBe(true);
    expect([null, undefined, 0, 8].some(isShortPlan)).toBe(false);
  });
});

describe("what stands ahead", () => {
  const stage = (title: string, done: number, open: number) => ({
    title,
    skills: [...Array(done + open).keys()].map((n) => ({ done: n < done })),
  });

  it("is the parts its days reach", () => {
    const level = [stage("People", 0, 4), stage("Home", 0, 4), stage("Town", 0, 4), stage("Day", 0, 4)];
    expect(aheadIn(7, level)).toEqual({ titles: ["People", "Home"], all: false });
    expect(aheadIn(14, level)).toEqual({ titles: ["People", "Home", "Town", "Day"], all: false });
    expect(aheadIn(30, level)).toMatchObject({ all: true });
  });

  it("leaves out what is done", () => {
    expect(aheadIn(7, [stage("People", 4, 0), stage("Home", 1, 3), stage("Town", 0, 4)])).toEqual({
      titles: ["Home", "Town"],
      all: true,
    });
    expect(aheadIn(7, [stage("People", 4, 0)])).toEqual({ titles: [], all: true });
  });
});
