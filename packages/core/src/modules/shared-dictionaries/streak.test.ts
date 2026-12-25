/**
 * Spec: days in a row.
 * A day with a word counts once. One missed day in any seven is forgiven but adds nothing; two misses close together,
 * or two days missed at a stretch, start over. Today without a word yet is no miss.
 */
import { describe, expect, it } from "vitest";
import { daysInRow, teamDaysInRow } from "./streak.js";

const december = (...days: number[]) => days.map((day) => `2026-12-${String(day).padStart(2, "0")}`);
const inRow = (days: number[], today: number) => daysInRow(december(...days), december(today)[0]!);

describe("daysInRow", () => {
  it("counts each day once, in any order, across months", () => {
    expect(inRow([], 5)).toBe(0);
    expect(inRow([3, 1, 2, 3], 3)).toBe(3);
    expect(daysInRow(["2026-11-30", "2026-12-01"], "2026-12-01")).toBe(2);
  });

  it("does not call today missed before it is over", () => {
    expect(inRow([1, 2, 3], 4)).toBe(3);
  });

  it("forgives one missed day in a week, without counting it", () => {
    expect(inRow([1, 2, 4, 5], 5)).toBe(4);
    expect(inRow([1, 2, 3], 5)).toBe(3);
    // The 3rd and the 10th are a week apart.
    expect(inRow([1, 2, 4, 5, 6, 7, 8, 9, 11], 11)).toBe(9);
  });

  it("starts over after a second miss within the week", () => {
    expect(inRow([1, 2, 4, 5, 7, 8], 8)).toBe(2);
    expect(inRow([1, 2, 4, 5], 7)).toBe(0);
  });

  it("starts over after two days missed at a stretch", () => {
    expect(inRow([1, 2, 5], 5)).toBe(1);
    expect(inRow([1, 2, 3], 6)).toBe(0);
  });
});

describe("team days in a row", () => {
  it("waits for everybody while there are up to four", () => {
    expect(teamDaysInRow([9, 5])).toBe(5);
    expect(teamDaysInRow([9, 8, 7, 0])).toBe(0);
  });

  it("needs four of a bigger team, whoever they are", () => {
    expect(teamDaysInRow([0, 9, 5, 8, 7])).toBe(5);
    expect(teamDaysInRow([0, 0, 0, 0, 0, 0, 30, 14, 14, 20])).toBe(14);
    expect(teamDaysInRow([9, 9, 9, 0, 0])).toBe(0);
  });

  it("is none without members", () => {
    expect(teamDaysInRow([])).toBe(0);
  });
});
