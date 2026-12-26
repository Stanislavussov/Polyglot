/**
 * Spec — the map of skills:
 * 1. Levels, stages and skills are as many as the plan says (@docs/tasks/102-big-path/00-frame.md); C2 has one stage.
 * 2. A skill is stored by its id, so the id names its level and stage and stands where it says.
 * 3. Every scene has all its texts in every language it is written in, short enough for a phone.
 * 4. An interface language without texts of its own reads English.
 * 5. What an aim has the learner ask or find out, the character's brief holds back in so many words.
 * 6. What was ticked while a level was four broad steps still counts, and an unknown id is passed over.
 * 7. Things alike on a shelf: only the whole description tells one from the others, and each word of it has a name.
 */
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "../../../shared/cefr.js";
import { doneSkills, findSkill, PATH_SKILL_IDS, pathStages, skillTextLang } from "./map.js";
import { type ShelfTrait, stillFitting } from "./shelf.js";
import { SKILL_TEXT_LANGS } from "./types.js";

/** Were colour and size enough, or what is inside alone, the learner would be done before they had described it. */
it("tells the things of a shelf apart only by the whole description", () => {
  const shelves = PATH_SKILL_IDS.flatMap((id) => findSkill(id)?.skill.shelf ?? []);
  expect(shelves.length).toBeGreaterThan(0);
  for (const { things, text } of shelves) {
    for (const [index, thing] of things.entries()) {
      const as = (...traits: ShelfTrait[]) =>
        stillFitting(things, Object.fromEntries(traits.map((trait) => [trait, { value: thing[trait], said: "" }])));
      expect(as("color", "size", "inside")).toEqual([index]);
      expect(as("color", "size").length).toBeGreaterThan(1);
      expect(as("inside").length).toBeGreaterThan(1);
      for (const lang of SKILL_TEXT_LANGS)
        for (const word of Object.values(thing)) expect(text[lang].names[word], `${lang} ${word}`).toBeTruthy();
    }
  }
});

describe("the map of skills", () => {
  it.each([
    ["A1", 4, 4],
    ["A2", 4, 5],
    ["B1", 4, 6],
    ["B2", 4, 6],
    ["C1", 4, 6],
    ["C2", 1, 4],
  ] as const)("%s has %i stages of %i skills", (level, stages, skills) => {
    expect(pathStages(level).map((stage) => stage.skills.length)).toEqual(Array(stages).fill(skills));
  });

  it("numbers every skill by the place it stands in, once", () => {
    const places = CEFR_LEVELS.flatMap((level) =>
      pathStages(level).flatMap(({ skills }, stage) => skills.map((_, n) => `${level}.${stage + 1}.${n + 1}`)),
    );
    expect(PATH_SKILL_IDS).toEqual(places);
    for (const level of CEFR_LEVELS)
      expect(pathStages(level).map(({ id }) => id)).toEqual(pathStages(level).map((_, n) => `${level}.${n + 1}`));
    expect(findSkill("B2.2.1")).toMatchObject({ level: "B2", skill: { id: "B2.2.1" } });
    expect(findSkill("B2-2")).toBeNull();
  });

  it("has every text of every scene, short enough to read at a glance", () => {
    for (const id of PATH_SKILL_IDS) {
      const { skill } = findSkill(id) ?? {};
      expect(skill?.partner, id).toBeTruthy();
      for (const lang of SKILL_TEXT_LANGS) {
        const { title, scene, aims } = skill?.text[lang] ?? { title: "", scene: "", aims: [] };
        expect(title.length, `${id} ${lang} title`).toBeLessThanOrEqual(65);
        expect(scene.length, `${id} ${lang} scene`).toBeLessThanOrEqual(180);
        for (const text of [title, scene, ...aims]) expect(text.trim(), `${id} ${lang}`).not.toBe("");
        for (const aim of aims) expect(aim.length, `${id} ${lang} ${aim}`).toBeLessThanOrEqual(65);
        // A Russian text left in the English column, or the other way round.
        expect(/[а-яё]/i.test(title + scene + aims.join("")), `${id} ${lang}`).toBe(lang === "ru");
      }
    }
  });

  it("holds back what the learner is to ask", () => {
    // "Ask them to repeat" and "ask for the bill" are requests: there is nothing to give away.
    const asks = /^(Ask (about|how|what|when|where|whether|the price)|Find out)|and ask theirs/;
    const givesAway = PATH_SKILL_IDS.flatMap((id) => {
      const { skill } = findSkill(id) ?? {};
      const asked = skill?.text.en.aims.filter((aim) => asks.test(aim)) ?? [];
      return asked.length > 0 && !/\b(only (when|if|once)|until asked|does not bring)\b/.test(skill?.partner ?? "")
        ? [`${id}: ${asked.join("; ")}`]
        : [];
    });
    expect(givesAway).toEqual([]);
  });

  it("reads English where a language has no texts", () => {
    expect(["ru", "en", "de", "kk"].map(skillTextLang)).toEqual(["ru", "en", "en", "en"]);
  });

  it("keeps what was ticked as a broad step", () => {
    expect([...doneSkills(["B2-1", "B2.2.3", "Z9"])]).toEqual([
      "B2.1.1",
      "B2.1.2",
      "B2.1.3",
      "B2.1.4",
      "B2.1.5",
      "B2.1.6",
      "B2.2.3",
    ]);
  });
});
