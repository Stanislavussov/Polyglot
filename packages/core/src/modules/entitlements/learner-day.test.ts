/** Spec — a daily limit covers the learner's calendar day and comes back whole at their midnight. */
import { describe, expect, it } from "vitest";
import { learnerDay } from "./learner-day.js";

const day = (timezone: string | null, at: string) => {
  const { start, end } = learnerDay(timezone === null ? null : { timezone }, new Date(at));
  return [start.toISOString(), end.toISOString()];
};

describe("learnerDay", () => {
  it("runs from midnight to midnight in the learner's timezone", () => {
    expect(day("Europe/Moscow", "2026-12-25T20:00:00Z")).toEqual([
      "2026-12-24T21:00:00.000Z",
      "2026-12-25T21:00:00.000Z",
    ]);
    expect(day("Europe/Moscow", "2026-12-25T21:00:00Z")[0]).toBe("2026-12-25T21:00:00.000Z");
  });

  it("names the same end all day long, instead of moving it with every try", () => {
    expect(day("America/New_York", "2026-12-25T06:00:00Z")[1]).toBe(day("America/New_York", "2026-12-26T04:59:00Z")[1]);
  });

  it("falls back to UTC for a learner without settings", () => {
    expect(day(null, "2026-12-25T20:00:00Z")).toEqual(["2026-12-25T00:00:00.000Z", "2026-12-26T00:00:00.000Z"]);
  });
});
