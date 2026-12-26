/**
 * Spec — the Path leads from one page to the next:
 * 1. Every stage of the day has an address of its own, and the page it opens knows from it which stage this is.
 * 2. An address nobody made here is no stage.
 *    The words to repeat and to learn have a game too, one the learner may open, under the same stage.
 * 3. The next stage is the first one after this that is still to do; after the last there is none, back to the Path.
 * 4. Practice opens the first skill still to do, by an address of its own on the Path; with every skill done, one of them again.
 * 5. After a scene comes what the advice puts first, then the next open skill, then those passed over; the one just played is never offered as the next.
 * 6. A page of the plan opened from the menu is its stage too; the plan followed is of the language last looked at.
 * 7. Nothing leads over the Path itself, the account, paying or a game.
 */
import { describe, expect, it } from "vitest";
import {
  gameOf,
  isGuided,
  nextStage,
  pathStageIn,
  planInUse,
  skillAfter,
  skillOfDay,
  stageHref,
  stageOfPage,
} from "./path-stage";
import type { PathLanguage, PathPlan } from "./types";

const stage = (id: string, skills: Record<string, boolean>): PathPlan["stages"][number] => ({
  id,
  title: id,
  skills: Object.entries(skills).map(([skill, done]) => ({ id: skill, title: skill, scene: "", aims: [], done })),
});

const plan = (
  done: string[] = [],
  tasks: PathPlan["tasks"][number]["id"][] = ["review", "words", "practice"],
): PathPlan => ({
  goal: "B2",
  minutes: 30,
  arrivals: [],
  tasks: tasks.map((id) => ({ id, done: done.includes(id), count: 0, target: 1 })),
  level: "B1",
  started: false,
  advice: null,
  adviceDue: false,
  stages: [stage("B1.1", { "B1.1.1": true, "B1.1.2": false }), stage("B1.2", { "B1.2.1": false })],
});

describe("the address of a stage", () => {
  it.each([
    ["review", "/review/?path=en.review"],
    ["words", "/learn/pick/?path=en.words"],
    ["learn", "/review/?path=en.learn"],
  ] as const)("%s opens %s and is read back", (task, href) => {
    expect(stageHref("en", plan(), task)).toBe(href);
    expect(pathStageIn(new URL(href, "https://site").search)).toEqual({ lang: "en", task });
  });

  it("practice opens the scene of the first skill still to do", () => {
    expect(stageHref("en", plan(), "practice")).toBe("/path/?lang=en&skill=B1.1.2");
    const learnt = { ...plan(), stages: [stage("B1.1", { "B1.1.1": true })] };
    expect(stageHref("en", learnt, "practice")).toBe("/path/?lang=en&skill=B1.1.1");
    const two = { ...plan(), stages: [stage("B1.1", { "B1.1.1": true, "B1.1.2": true })] };
    const days = [1, 2].map((day) => skillOfDay(two, new Date(2026, 11, day))?.id);
    expect(days).toEqual(["B1.1.2", "B1.1.1"]);
  });

  it.each([
    "",
    "?path=en.practice",
    "?path=",
    "?path=en",
    "?path=en.game",
    "?path=.review",
    "?path=//evil.review",
  ])("%j is no stage", (search) => {
    expect(pathStageIn(search)).toBeNull();
  });
});

describe("the game of a stage", () => {
  const all = () => true;

  it("spells the words to repeat and recognises the new ones", () => {
    expect(gameOf("de", "review", all)).toEqual({ page: "snake", href: "/learn/snake/?path=de.review" });
    expect(gameOf("de", "learn", all)).toEqual({ page: "feed", href: "/learn/feed/?path=de.learn" });
    expect(pathStageIn("?path=de.learn")).toEqual({ lang: "de", task: "learn" });
  });

  it("is one this learner may open, or none", () => {
    expect(gameOf("de", "review", (game) => game === "feed")).toEqual({
      page: "feed",
      href: "/learn/feed/?path=de.review",
    });
    expect(gameOf("de", "learn", (game) => game === "snake")).toBeNull();
    expect(gameOf("de", "review", () => false)).toBeNull();
  });

  it("is not there for saving words and for the scene", () => {
    expect(gameOf("de", "words", all)).toBeNull();
    expect(gameOf("de", "practice", all)).toBeNull();
  });
});

describe("what comes next", () => {
  it("is the first stage after this one that is still to do", () => {
    expect(nextStage(plan(), "review")?.id).toBe("words");
    expect(nextStage(plan(["words"]), "review")?.id).toBe("practice");
  });

  it("is nothing after the last one", () => {
    expect(nextStage(plan(), "practice")).toBeNull();
    expect(nextStage(plan([], ["review", "words"]), "words")).toBeNull();
  });

  it("starts from the first when this one has left the day's list", () => {
    expect(nextStage(plan([], ["words", "practice"]), "review")?.id).toBe("words");
  });
});

describe("the skill after a scene", () => {
  it("is the next one open, then one passed over", () => {
    expect(skillAfter(plan(), "B1.1.2")?.id).toBe("B1.2.1");
    expect(skillAfter(plan(), "B1.2.1")?.id).toBe("B1.1.2");
  });

  it("is first what the advice puts first", () => {
    const advised = { ...plan(), advice: { text: "", focus: ["B1.2.1"], minutes: null } };
    expect(skillOfDay(advised)?.id).toBe("B1.2.1");
    expect(skillAfter(advised, "B1.1.1")?.id).toBe("B1.2.1");
    expect(skillAfter(advised, "B1.2.1")?.id).toBe("B1.1.2");
  });

  it("is never the one just played", () => {
    const last = { ...plan(), stages: [stage("B1.1", { "B1.1.1": true, "B1.1.2": false })] };
    expect(skillAfter(last, "B1.1.2")).toBeNull();
  });
});

describe("which stage a page is", () => {
  it("knows a stage by its page", () => {
    expect(stageOfPage(plan(), "review")).toBe("review");
    expect(stageOfPage(plan(), "pick")).toBe("words");
    expect(stageOfPage(plan([], ["words", "practice"]), "review")).toBeNull();
    expect(stageOfPage(plan(), "translate")).toBeNull();
  });

  it("follows the language last looked at, else the first with a plan", () => {
    const item = (lang: string, planned: boolean): PathLanguage => ({
      lang,
      level: null,
      opensAt: null,
      plan: planned ? plan() : null,
    });
    const languages = [item("de", false), item("en", true), item("cs", true)];
    expect(planInUse(languages, "cs")?.lang).toBe("cs");
    expect(planInUse(languages, "de")?.lang).toBe("en");
    expect(planInUse([item("de", false)], null)).toBeNull();
  });

  it("leaves the Path, the account and the games alone", () => {
    for (const page of ["translate", "dictionary", "review", "mentor", "learn"] as const)
      expect(isGuided(page)).toBe(true);
    for (const page of ["path", "plan", "settings", "snake", "games", "kids"] as const)
      expect(isGuided(page)).toBe(false);
  });
});
