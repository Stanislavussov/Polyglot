/** Spec for the goal ladder's pure rules: the bot and the web both judge a day by these. */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROGRESS_GOALS,
  dayTaskState,
  isActiveDayKind,
  learningDays,
  milestonesReached,
  nearestGoal,
  nextMilestone,
  rhythmWeek,
  safeTimezone,
} from "../progress-goals.js";

const cfg = DEFAULT_PROGRESS_GOALS;

describe("isActiveDayKind", () => {
  it("counts review, save and mature — never presence or tokens", () => {
    expect(["review", "save", "mature"].every((kind) => isActiveDayKind(kind))).toBe(true);
    for (const kind of ["translate", "mentor_turn", "praise", "weekly_proof", "reward", "milestone"]) {
      expect(isActiveDayKind(kind)).toBe(false);
    }
  });
});

describe("learningDays", () => {
  const at = (kind: string, iso: string) => ({ kind, occurredAt: new Date(iso) });

  it("counts distinct days of learning events only", () => {
    const events = [
      at("review", "2026-10-02T08:00:00.000Z"),
      at("review", "2026-10-02T09:00:00.000Z"),
      at("save", "2026-10-03T08:00:00.000Z"),
      at("mature", "2026-10-04T08:00:00.000Z"),
      at("translate", "2026-10-05T08:00:00.000Z"),
      at("mentor_turn", "2026-10-06T08:00:00.000Z"),
    ];
    expect(learningDays(events, "UTC")).toBe(3);
  });

  it("buckets by the user's local day", () => {
    const events = [at("review", "2026-10-02T22:30:00.000Z"), at("review", "2026-10-03T05:00:00.000Z")];
    expect(learningDays(events, "Europe/Prague")).toBe(1);
  });
});

describe("safeTimezone", () => {
  it("falls back to UTC on garbage", () => {
    expect(safeTimezone("Europe/Prague")).toBe("Europe/Prague");
    expect(safeTimezone("Not/AZone")).toBe("UTC");
    expect(safeTimezone(null)).toBe("UTC");
  });
});

describe("milestones", () => {
  it("names every milestone at or below the mature count", () => {
    expect(milestonesReached(9)).toEqual([]);
    expect(milestonesReached(50)).toEqual([10, 50]);
  });

  it("points at the next one and never steps back below a badge already earned", () => {
    expect(nextMilestone(44, [10])).toEqual({ target: 50, remaining: 6 });
    // Words lapsed from 52 to 44: the 50 badge stays, the next target is 100.
    expect(nextMilestone(44, [10, 50])).toEqual({ target: 100, remaining: 56 });
    expect(nextMilestone(600, [10, 50, 100, 250, 500])).toBeNull();
  });
});

describe("day and week", () => {
  it("is done at the configured number of reviews", () => {
    expect(dayTaskState(4, cfg)).toEqual({ done: false, reviews: 4, target: 5 });
    expect(dayTaskState(5, cfg).done).toBe(true);
  });

  it("is a rhythm week at four active days of seven", () => {
    expect(rhythmWeek(3, cfg)).toEqual({ met: false, days: 3, target: 4 });
    expect(rhythmWeek(4, cfg).met).toBe(true);
  });

  it("offers the smallest unmet step first", () => {
    expect(nearestGoal({ dayDone: false, weekMet: false })).toBe("day");
    expect(nearestGoal({ dayDone: true, weekMet: false })).toBe("week");
    expect(nearestGoal({ dayDone: true, weekMet: true })).toBeNull();
  });
});
