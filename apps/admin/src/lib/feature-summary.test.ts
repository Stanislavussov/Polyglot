import { describe, expect, it } from "vitest";
import type { FeatureStatsRow } from "./api";
import { change, compareFeatures, summarize } from "./feature-summary";

const row = (key: string, part: Partial<FeatureStatsRow> = {}): FeatureStatsRow => ({
  key,
  uses: 0,
  users: 0,
  returningUsers: 0,
  aiCalls: 0,
  aiFailed: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  unpricedCalls: 0,
  avgDurationMs: null,
  ...part,
});

const translation = row("translation", { uses: 100, users: 9, aiCalls: 100, costUsd: 3 });
const mentor = row("mentor", { uses: 10, users: 2, aiCalls: 10, costUsd: 1 });
const once = row("photo", { uses: 1, users: 1, aiCalls: 1, costUsd: 0.5 });
const untouched = row("friends");
const total = row("total", { uses: 111, users: 10, costUsd: 5 });

describe("the features summary", () => {
  it("names the most used, the most expensive and the dearest use, but not one tried once", () => {
    expect(summarize([mentor, once, translation, untouched], total)).toEqual([
      { question: "Used most", answer: "Translation", detail: "100 uses by 9 of 10 people" },
      { question: "Costs most", answer: "Translation", detail: "$3.00, 60% of all spending" },
      { question: "Dearest to use", answer: "Mentor", detail: "$100.00 per 1,000 uses" },
    ]);
  });

  it("says when much of the spending has no feature", () => {
    const lines = summarize([translation, row("unattributed", { aiCalls: 5, costUsd: 1 })], total);
    expect(lines.at(-1)).toMatchObject({ question: "Not tied to a feature", answer: "$1.00" });
  });

  it("has nothing to say about an empty period", () => {
    expect(summarize([untouched], row("total"))).toEqual([]);
  });

  it.each([
    [150, 100, "+50%"],
    [50, 100, "\u221250%"],
    [100, 100, "no change"],
    [5, 0, ""],
    [5, undefined, ""],
  ])("compares %s with %s as '%s'", (now, before, text) => expect(change(now, before)).toBe(text));

  it("puts people and cost of each feature side by side, and lists the untouched apart", () => {
    const { shown, untouched: rest } = compareFeatures([mentor, untouched, translation], total, "people");
    expect(shown.map(({ row: { key }, peopleBar, costShare }) => [key, peopleBar, costShare])).toEqual([
      ["translation", 1, 0.6],
      ["mentor", 2 / 9, 0.2],
    ]);
    expect(rest).toEqual(["Friends"]);
  });
});
