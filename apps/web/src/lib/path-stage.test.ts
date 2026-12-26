/**
 * Spec — the Path leads from one page to the next:
 * 1. Every stage of the day has an address of its own, and the page it opens knows from it which stage this is.
 * 2. An address nobody made here is no stage.
 * 3. The next stage is the first one after this that is still to do; after the last there is none, back to the Path.
 * 4. Practice opens the best of the day's ways this learner may open; with none open it is collecting words.
 *    New words are learned in one of two games, by turns; with both closed, on the cards.
 * 5. A page of the plan opened from the menu is its stage too; the plan followed is of the language last looked at.
 * 6. Nothing leads over the Path itself, the account, paying or a game.
 */
import { describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ closed: [] as string[] }));
vi.mock("./paid-features", () => ({ featureAccess: (id: string) => (access.closed.includes(id) ? "off" : "ok") }));

import {
  isGuided,
  nextStage,
  pathStageIn,
  planInUse,
  practiceModes,
  practiceText,
  stageHref,
  stageOfPage,
} from "./path-stage";
import type { PathLanguage, PathPlan } from "./types";

const plan = (
  done: string[] = [],
  tasks: PathPlan["tasks"][number]["id"][] = ["review", "words", "practice"],
  practice: PathPlan["practice"] = ["expressions", "mentor"],
): PathPlan => ({
  goal: "B2",
  minutes: 30,
  arrivals: [],
  tasks: tasks.map((id) => ({ id, done: done.includes(id), count: 0, target: 1 })),
  eased: false,
  practice,
  level: "B1",
  steps: [
    { id: "B1-1", done: true, practice: ["mentor", "grammar"] },
    { id: "B1-2", done: false, practice: ["expressions", "mentor"] },
  ],
});

const EVEN_DAY = new Date(2026, 11, 27, 9);
const NEXT_DAY = new Date(2026, 11, 28, 9);

describe("the address of a stage", () => {
  it("leads to another game the next day, past a closed one, and to the cards with both closed", () => {
    expect(stageHref("en", plan(), "learn", NEXT_DAY)).toBe("/learn/feed/?path=en.learn");
    access.closed = ["feed"];
    expect(stageHref("en", plan(), "learn", NEXT_DAY)).toBe("/learn/snake/?path=en.learn");
    access.closed = ["feed", "snake"];
    expect(stageHref("en", plan(), "learn", NEXT_DAY)).toBe("/review/?path=en.learn");
    access.closed = [];
  });

  it.each([
    ["review", "/review/?path=en.review"],
    ["words", "/learn/pick/?path=en.words"],
    ["learn", "/learn/snake/?path=en.learn"],
    ["practice", "/learn/expressions/?path=en.practice"],
  ] as const)("%s opens %s and is read back", (task, href) => {
    expect(stageHref("en", plan(), task, EVEN_DAY)).toBe(href);
    expect(pathStageIn(new URL(href, "https://site").search)).toEqual({ lang: "en", task });
  });

  it.each([
    "",
    "?path=",
    "?path=en",
    "?path=en.game",
    "?path=.review",
    "?path=//evil.review",
  ])("%j is no stage", (search) => {
    expect(pathStageIn(search)).toBeNull();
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

describe("where a step is trained", () => {
  it("only in what is open to the learner, else by collecting words", () => {
    access.closed = ["expressions"];
    expect(practiceModes(plan()).map(({ page }) => page)).toEqual(["mentor"]);
    access.closed = ["expressions", "mentor"];
    expect(practiceModes(plan()).map(({ page }) => page)).toEqual(["pick"]);
    access.closed = [];
  });

  it("is about the step, or about the learner's own mistakes", () => {
    expect(practiceText(plan())).toBe("web.path.step.B1-2");
    expect(practiceText(plan([], ["practice"], ["mistakes", "mentor"]))).toBe("web.path.practiceMistakes");
    access.closed = ["mistakes"];
    expect(practiceText(plan([], ["practice"], ["mistakes", "mentor"]))).toBe("web.path.step.B1-2");
    access.closed = [];
  });

  it("knows a stage by its page", () => {
    access.closed = [];
    expect(stageOfPage(plan(), "review")).toBe("review");
    expect(stageOfPage(plan(), "pick")).toBe("words");
    expect(stageOfPage(plan(), "expressions")).toBe("practice");
    expect(stageOfPage(plan([], ["review", "words"]), "expressions")).toBeNull();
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
