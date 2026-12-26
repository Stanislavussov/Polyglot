import { describe, expect, it } from "vitest";
import type { FeatureListItem, FeatureListResponse } from "./api";
import { answerText, changeOf, EVERYTHING, groupsOf, losers, SWITCHED_OFF, sectionsOf } from "./feature-list";

const item = (name: string, group: string, parts: FeatureListItem[] = []): FeatureListItem => ({
  id: name,
  name,
  about: `What ${name} is`,
  keywords: "",
  modes: [],
  group: { id: group.toLowerCase(), label: group },
  movable: true,
  on: true,
  switchable: true,
  limits: null,
  plans: {},
  parts,
});
const list: FeatureListResponse = {
  plans: [
    { name: "free", label: "Free" },
    { name: "pro", label: "Pro" },
  ],
  roles: [{ id: "role:tester", label: "Testers and admins" }],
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
      { name: SWITCHED_OFF, count: 0 },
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

  it("keeps only what the typed words find, within the chosen plan", () => {
    const names = (group: string, query: string) =>
      sectionsOf(list, group, query).flatMap(({ sections }) =>
        sections.flatMap(({ rows }) => rows.map(({ item }) => item.name)),
      );
    expect(names(EVERYTHING, "voice")).toEqual(["By voice"]);
    expect(names("Free", "voice")).toEqual([]);
    expect(names(EVERYTHING, " ")).toHaveLength(4);
  });

  it("gathers what is off in one place, whatever plan it starts with", () => {
    const off = { ...item("Snake", "Pro"), on: false };
    const some = { ...list, sections: [...list.sections, { category: "Games", name: "More", items: [off] }] };
    expect(groupsOf(some).find(({ name }) => name === SWITCHED_OFF)?.count).toBe(1);
    expect(sectionsOf(some, SWITCHED_OFF)).toMatchObject([{ sections: [{ rows: [{ item: { name: "Snake" } }] }] }]);
  });

  describe("a change", () => {
    const photo = {
      ...item("Photo", "Free"),
      limits: { free: 5, pro: null },
      plans: { free: { count: 5, per: "day" }, pro: { count: null, per: null } },
    } as FeatureListItem;

    it("sends the group and only the numbers that differ; an empty one is no limit", () => {
      expect(changeOf(photo, "pro", { free: "5", pro: "" })).toEqual({ group: "pro" });
      expect(changeOf(photo, "free", { free: " 0 ", pro: "60" })).toEqual({
        group: "free",
        limits: { free: 0, pro: 60 },
      });
      expect(changeOf(photo, "free", { free: "", pro: "" })).toEqual({ group: "free", limits: { free: null } });
      expect(changeOf({ ...photo, movable: false }, "free", { free: "9", pro: "" })).toEqual({ limits: { free: 9 } });
    });

    it.each(["-1", "1.5", "many"])("refuses %s", (text) => {
      expect(changeOf(photo, "free", { free: text, pro: "" })).toEqual(expect.any(String));
    });

    it("names who loses it", () => {
      expect(losers(photo, "free", list)).toEqual([]);
      expect(losers(photo, "pro", list)).toEqual(["Free"]);
      expect(losers(photo, "role:tester", list)).toEqual(["Free", "Pro"]);
    });
  });
});
