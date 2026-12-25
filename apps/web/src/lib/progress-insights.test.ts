import { describe, expect, it } from "vitest";
import { progressInsights } from "./progress-insights";
import type { ProgressMetrics } from "./types";

// Spec: the Progress page splits the learner's state into "going well" and "to improve".
// - Each list holds at most 3 items, most important first.
// - Due cards always lead "to improve": they are the one action that pays off today.
// - A brand-new learner (no words) gets a single "save your first word" step and no praise.
// - What was learned leads "going well": words already known, else words on their way.

const base: ProgressMetrics = {
  band: "steady",
  words: 40,
  mature: 12,
  stages: { new: 8, learning: 15, known: 5, mature: 12 },
  due: 0,
  activeDays: 10,
  ladder: {
    day: { reviews: 5, target: 5, done: true },
    week: { days: 4, target: 4, met: true },
    milestone: { target: 50, remaining: 38 },
  },
};

describe("progressInsights", () => {
  it("leads with the words already known, then a finished day and a met rhythm", () => {
    const { good, improve } = progressInsights(base);
    expect(good).toEqual([
      { key: "known", params: { count: 17 } },
      { key: "todayDone", params: {} },
      { key: "weekRhythm", params: { days: 4 } },
    ]);
    expect(improve).toEqual([]);
  });

  it("praises words on their way when none is known yet — the first session already shows", () => {
    const metrics = { ...base, stages: { new: 3, learning: 2, known: 0, mature: 0 } };
    expect(progressInsights(metrics).good[0]).toEqual({ key: "learning", params: { count: 2 } });
  });

  it("puts due cards first in the to-improve list", () => {
    const metrics = { ...base, due: 7, ladder: { ...base.ladder!, day: { reviews: 1, target: 5, done: false } } };
    const { improve } = progressInsights(metrics);
    expect(improve[0]).toEqual({ key: "reviewDue", params: { count: 7 } });
    expect(improve.map((item) => item.key)).toContain("todayTodo");
  });

  it("still praises known words without a ladder", () => {
    const { good, improve } = progressInsights({ ...base, ladder: undefined, due: 3 });
    expect(good.map((item) => item.key)).toEqual(["known"]);
    expect(improve.map((item) => item.key)).toEqual(["reviewDue"]);
  });

  it("gives a new learner one first step and no praise", () => {
    expect(progressInsights({ ...base, words: 0, mature: 0, ladder: undefined })).toEqual({
      good: [],
      improve: [{ key: "firstWord", params: {} }],
    });
  });

  it("caps each list at three items", () => {
    expect(progressInsights({ ...base, due: 4 }).good.length).toBeLessThanOrEqual(3);
  });
});
