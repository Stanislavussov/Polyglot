/** Spec — the pictures of the steps: every step has one, and no two steps of a level share it. */
import { CEFR_LEVELS, PATH_SKILL_IDS } from "@polyglot/core";
import { expect, it } from "vitest";
import { SKILL_ICON } from "./path-icons";

it("has a picture for every step", () => {
  expect(Object.keys(SKILL_ICON).sort()).toEqual([...PATH_SKILL_IDS].sort());
  expect(Object.values(SKILL_ICON).every(Boolean)).toBe(true);
});

it.each(CEFR_LEVELS)("no two steps of %s look the same", (level) => {
  const icons = PATH_SKILL_IDS.filter((id) => id.startsWith(level)).map((id) => SKILL_ICON[id]);
  expect(new Set(icons).size).toBe(icons.length);
});
