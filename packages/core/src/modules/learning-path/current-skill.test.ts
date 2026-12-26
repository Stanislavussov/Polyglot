/** Spec — the skill to take up is the first open one the advice puts first, else the first open one as they are written. */
import { expect, it } from "vitest";
import { currentSkill, skillsInTurn } from "./current-skill.js";

const plan = (done: string[], focus: string[] = []) => ({
  stages: [
    ["a", "b"],
    ["c", "d"],
  ].map((ids) => ({ skills: ids.map((id) => ({ id, done: done.includes(id) })) })),
  advice: { text: "", focus, minutes: null },
});

it.each([
  [plan([]), "a"],
  [plan(["a"]), "b"],
  [plan(["a"], ["d", "c"]), "d"],
  [plan(["a", "d"], ["d", "c"]), "c"],
  [plan([], ["gone"]), "a"],
  [plan(["a", "b", "c", "d"], ["a"]), undefined],
])("takes the right one up", (given, id) => {
  expect(currentSkill(given)?.id).toBe(id);
});

it("names every skill once", () => {
  expect(skillsInTurn(plan([], ["c"])).map(({ id }) => id)).toEqual(["c", "a", "b", "d"]);
  expect(skillsInTurn({ stages: plan([]).stages, advice: null })).toHaveLength(4);
});
