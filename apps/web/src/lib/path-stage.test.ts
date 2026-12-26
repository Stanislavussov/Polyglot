/**
 * Spec — the Path leads from one page to the next:
 * 1. Every stage of the day has an address of its own, and the page it opens knows from it which stage this is.
 * 2. An address nobody made here is no stage.
 *    The words to repeat and to learn have a game too, one the learner may open, under the same stage.
 * 3. The next stage is the first one after this that is still to do; after the last come those passed over; with none left, back to the Path.
 *    Coming back, the learner goes on with the stage they left, and with the scene they began, as long as it is not done.
 * 4. Practice opens the first skill still to do, by an address of its own on the Path; with every skill done, one of them again.
 *    A short route without scenes takes up the next step each day; with them the one played ticks itself.
 * 5. After a scene comes what the advice puts first, then the next open skill, then those passed over; the one just played is never offered as the next.
 * 6. Picking words from the menu is its stage too; Review from the menu is not, for its cards are others than the plan counts. The plan followed is of the language last looked at.
 *    The learner sees at most three parts of a day: saving new words and learning them are one, done when both are.
 *    Not looked at here yet, it is the one set out on today. Opened from the plan after its day is done, a page has its language and no stage.
 * 7. Nothing leads over the Path itself, the account, paying or a game.
 */
import { describe, expect, it } from "vitest";
import {
  dayParts,
  isGuided,
  nextStage,
  pathStageIn,
  planDealIn,
  planInUse,
  planLangIn,
  skillAfter,
  skillOfDay,
  stageDue,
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
  note: null,
  short: null,
  month: null,
  summariesDue: [],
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
    const days = [1, 2].map((day) => skillOfDay(two, undefined, new Date(2026, 11, day))?.id);
    expect(days).toEqual(["B1.1.2", "B1.1.1"]);
  });

  it("a short route without scenes goes on to another step each day", () => {
    const onDay = (
      day: number,
      tasks?: PathPlan["tasks"][number]["id"][],
      practised: { id: string; title: string }[] = [],
    ) => skillOfDay({ ...plan([], tasks), short: { days: 7, day, over: false, practised } })?.id;
    const words: PathPlan["tasks"][number]["id"][] = ["words", "learn"];
    expect([1, 2, 3].map((day) => onDay(day, words))).toEqual(["B1.1.2", "B1.2.1", "B1.1.2"]);
    // One ticked by hand has left the open ones already.
    expect(onDay(2, words, [{ id: "B1.1.1", title: "" }])).toBe("B1.1.2");
    expect([1, 2].map((day) => onDay(day))).toEqual(["B1.1.2", "B1.1.2"]);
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

describe("what comes next", () => {
  it("is the first stage after this one that is still to do", () => {
    expect(nextStage(plan(), "review")?.id).toBe("words");
    expect(nextStage(plan(["words"]), "review")?.id).toBe("practice");
  });

  it("is nothing after the last one", () => {
    expect(nextStage(plan(["review", "words"]), "practice")).toBeNull();
    expect(nextStage(plan(["review"], ["review", "words"]), "words")).toBeNull();
  });

  it("is what was passed over, once the last one is behind", () => {
    expect(nextStage(plan(["words"]), "practice")?.id).toBe("review");
    expect(nextStage(plan(["review", "practice"]), "practice")?.id).toBe("words");
  });

  it("starts from the first when this one has left the day's list", () => {
    expect(nextStage(plan([], ["words", "practice"]), "review")?.id).toBe("words");
  });
});

describe("the parts of a day", () => {
  const parts = (done: string[], tasks?: Parameters<typeof plan>[1]) =>
    dayParts(plan(done, tasks)).map(({ id, task, done: over }) => [id, task.id, over]);

  it("has the new words as one, first to save and then to learn", () => {
    const all = ["review", "words", "learn", "practice"] as const;
    expect(parts([], [...all])).toEqual([
      ["review", "review", false],
      ["new", "words", false],
      ["practice", "practice", false],
    ]);
    expect(parts(["words"], [...all])[1]).toEqual(["new", "learn", false]);
    expect(parts(["words", "learn"], [...all])[1]).toEqual(["new", "learn", true]);
  });

  it("is half-way through the new words once they are saved", () => {
    const shares = (done: string[]) =>
      dayParts(plan(done, ["review", "words", "learn", "practice"])).map(({ share }) => share);
    expect(shares([])).toEqual([0, 0, 0]);
    expect(shares(["review", "words"])).toEqual([1, 0.5, 0]);
    expect(shares(["words", "learn"])).toEqual([0, 1, 0]);
  });

  it("leaves out what the day does not ask for", () => {
    expect(parts([], ["learn"])).toEqual([["new", "learn", false]]);
  });
});

describe("coming back to the day", () => {
  it("goes on with the stage left, then from there", () => {
    expect(stageDue(plan(), null)?.id).toBe("review");
    expect(stageDue(plan(), { task: "words" })?.id).toBe("words");
    expect(stageDue(plan(["words"]), { task: "words" })?.id).toBe("practice");
    expect(stageDue(plan(["words", "practice"]), { task: "practice" })?.id).toBe("review");
    expect(stageDue(plan(["review", "words", "practice"]), { task: "words" })).toBeNull();
  });

  it("goes on with the scene begun, unless it is done or gone", () => {
    expect(stageHref("en", plan(), "practice", "B1.2.1")).toBe("/path/?lang=en&skill=B1.2.1");
    expect(stageHref("en", plan(), "practice", "B1.1.1")).toBe("/path/?lang=en&skill=B1.1.2");
    expect(stageHref("en", plan(), "practice", "C2.9.9")).toBe("/path/?lang=en&skill=B1.1.2");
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
    expect(stageOfPage(plan(), "pick")).toBe("words");
    expect(stageOfPage(plan([], ["review", "practice"]), "pick")).toBeNull();
    expect(stageOfPage(plan(), "review")).toBeNull();
    expect(stageOfPage(plan(), "translate")).toBeNull();
  });

  it("follows the language last looked at, else the first with a plan", () => {
    const item = (lang: string, planned: boolean): PathLanguage => ({
      lang,
      level: null,
      tested: false,
      opensAt: null,
      plan: planned ? plan() : null,
    });
    const languages = [item("de", false), item("en", true), item("cs", true)];
    expect(planInUse(languages, "cs")?.lang).toBe("cs");
    expect(planInUse(languages, "de")?.lang).toBe("en");
    expect(planInUse([item("de", false)], null)).toBeNull();
  });

  it("follows the plan set out on elsewhere when none was looked at here", () => {
    const item = (lang: string, started: boolean): PathLanguage => ({
      lang,
      level: null,
      tested: false,
      opensAt: null,
      plan: { ...plan(), started },
    });
    const languages = [item("en", false), item("cs", true)];
    expect(planInUse(languages, null)?.lang).toBe("cs");
    expect(planInUse(languages, "en")?.lang).toBe("en");
  });

  it("knows the language of the plan a page was opened from", () => {
    expect(planDealIn("?path=cs.learn")).toEqual({ lang: "cs", task: "learn" });
    expect(planDealIn("?lang=cs")).toEqual({ lang: "cs" });
    expect(pathStageIn("?lang=cs")).toBeNull();
    for (const search of ["", "?lang=", "?lang=all%20of", "?q=lang"]) {
      expect(planLangIn(search)).toBeUndefined();
      expect(planDealIn(search)).toBeNull();
    }
  });

  it("leaves the Path, the account and the games alone", () => {
    for (const page of ["translate", "dictionary", "review", "mentor", "learn"] as const)
      expect(isGuided(page)).toBe(true);
    for (const page of ["path", "plan", "settings", "snake", "games", "kids"] as const)
      expect(isGuided(page)).toBe(false);
  });
});
