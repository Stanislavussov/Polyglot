/**
 * Spec — the map of skills:
 * 1. Levels, stages and skills are as many as the plan says (@docs/tasks/102-big-path/00-frame.md); C2 has one stage.
 * 2. A skill is stored by its id, so the id names its level and stage and stands where it says.
 * 3. Every scene has all its texts in every language it is written in, short enough for a phone.
 * 4. An interface language without texts of its own reads English.
 * 5. What an aim has the learner ask or find out, the character's brief holds back in so many words.
 * 6. What was ticked while a level was four broad steps still counts, and an unknown id is passed over.
 * 7. A riddle has an answer for every secret, most answers are wrong, and each has its words in every language. The backpacks
 *    all look different, and no single answer leaves only one.
 */
import { describe, expect, it } from "vitest";
import { CEFR_LEVELS } from "../../../shared/cefr.js";
import { doneSkills, findSkill, PATH_SKILL_IDS, pathStages, skillTextLang } from "./map.js";
import { SKILL_TEXT_LANGS } from "./types.js";

describe("the riddles", () => {
  const games = PATH_SKILL_IDS.flatMap((id) => {
    const game = findSkill(id)?.skill.game;
    return game ? [{ id, game }] : [];
  });
  const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);

  it.each(games)("$id: can be solved, never by any answer, and differs from one secret to another", ({ game }) => {
    const right = upTo(game.secrets).map((secret) =>
      upTo(game.answers).filter((answer) => game.isRight(secret, answer)),
    );
    for (const answers of right) {
      expect(answers.length).toBeGreaterThan(0);
      expect(answers.length).toBeLessThanOrEqual(2);
    }
    expect(new Set(right.map(String)).size).toBe(game.secrets);
    expect(new Set(upTo(game.secrets).map(game.brief)).size).toBe(game.secrets);
  });

  it.each(games)("$id: has every answer in words, each its own, in every language", ({ game }) => {
    for (const lang of SKILL_TEXT_LANGS) {
      const { answers, how, give, secrets } = game.view(lang);
      expect(answers).toHaveLength(game.answers);
      expect(secrets).toBe(game.secrets);
      expect(new Set(answers).size).toBe(answers.length);
      for (const text of [how, give, ...answers]) {
        expect(text).not.toMatch(/undefined/);
        expect(/[а-яё]/i.test(text), text).toBe(lang === "ru");
      }
    }
  });

  it("has every backpack look its own way, and no single answer that gives it away", () => {
    const view = findSkill("A1.2.2")?.skill.game?.view("en");
    const things = view?.kind === "shelf" ? view.things : [];
    expect(new Set(things.map(({ color, size, detail }) => `${color} ${size} ${detail}`)).size).toBe(8);
    for (const trait of ["color", "size", "detail", "inside"] as const)
      for (const thing of things)
        expect(things.filter((other) => other[trait] === thing[trait]).length, thing[trait]).toBeGreaterThan(1);
  });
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
