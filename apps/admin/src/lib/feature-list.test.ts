import { describe, expect, it } from "vitest";
import type { FeatureListItem, FeatureListResponse } from "./api";
import { answerText, EVERYTHING, groupsOf, sectionsOf } from "./feature-list";

const item = (name: string, group: string, parts: FeatureListItem[] = []): FeatureListItem => ({
  name,
  about: null,
  modes: [],
  group,
  plans: {},
  parts,
});
const list: FeatureListResponse = {
  plans: [
    { name: "free", label: "Free" },
    { name: "pro", label: "Pro" },
  ],
  sections: [
    { category: "Games", name: "Word games", items: [item("Explain", "Free", [item("By voice", "Pro")])] },
    { category: "Games", name: "For children", items: [item("Kids", "Free")] },
    { category: "Activities", name: "Lessons", items: [item("Lesson", "Testers and admins")] },
  ],
};

describe("the list of all features", () => {
  it.each([
    [null, "—"],
    [{ count: null, per: null }, "✓"],
    [{ count: 30, per: "month" }, "30 a month"],
    [{ count: 10, per: "day", shared: true }, "10 a day, shared"],
    [{ count: 1, per: "lifetime" }, "1 in all"],
  ] as const)("says %j as %s", (answer, text) => {
    expect(answerText(answer)).toBe(text);
  });

  it("offers each plan and role with its number of features", () => {
    expect(groupsOf(list)).toEqual([
      { name: EVERYTHING, count: 4 },
      { name: "Free", count: 2 },
      { name: "Pro", count: 1 },
      { name: "Testers and admins", count: 1 },
    ]);
  });

  it("keeps the categories, and drops what the choice leaves empty", () => {
    expect(sectionsOf(list, EVERYTHING).map(({ name }) => name)).toEqual(["Games", "Activities"]);
    const pro = sectionsOf(list, "Pro");
    expect(pro).toMatchObject([
      { name: "Games", sections: [{ name: "Word games", rows: [{ part: true, item: { name: "By voice" } }] }] },
    ]);
  });
});
