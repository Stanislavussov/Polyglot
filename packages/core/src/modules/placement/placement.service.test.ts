/**
 * Spec — taking the level test, on any channel:
 * 1. The answers alone say what to ask next; a wrong character, too many answers or an unknown language is refused.
 * 2. "I don't know" counts as wrong. The options of a question always stand in the same order.
 * 3. The last answer stores the result once: sent again it gives the same result and stores nothing.
 * 4. The test opens again after 30 days; at once for a tester or an admin, and for who only said "I am starting".
 * 5. A learner may name their own level any day, over a test too. The plan is not begun anew by naming the same one, and
 *    a test taken this month stays closed.
 * 6. The result is told in words, with no figure but the levels, and says whether words or grammar are ahead. A level that was
 *    only named says nothing of it.
 * 7. Grammar is learned at the next level, or at the one reached when the words are ahead of it.
 */
import { describe, expect, it } from "vitest";
import type { PlacementRepository, PlacementResult } from "../../ports/placement.repository.js";
import { placementLean, placementOptions, playPlacement } from "./placement.js";
import {
  grammarLevel,
  nameOwnLevel,
  PLACEMENT_BEGINNER,
  placementSummary,
  takePlacement,
} from "./placement.service.js";
import { PLACEMENT_LANGUAGES, PLACEMENT_LEVELS, placementQuestions } from "./questions.js";

const NOW = new Date("2026-12-25T10:00:00Z");
const daysLater = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

function memory() {
  const rows: PlacementResult[] = [];
  let at = NOW;
  const repo: PlacementRepository = {
    add: async (result) => void rows.push({ ...result, takenAt: at }),
    latest: async (userId) =>
      rows.filter((row, i) => row.userId === userId && !rows.slice(i + 1).some((r) => r.lang === row.lang)),
    all: async () => rows,
  };
  const take = (
    answers: string,
    options: { group?: "product" | "tester" | "admin"; now?: Date; lang?: string } = {},
  ) => {
    at = options.now ?? NOW;
    return takePlacement(repo, {
      learner: { id: 1, audienceGroup: options.group ?? "product" },
      lang: options.lang ?? "en",
      answers,
      now: at,
    });
  };
  const name = (from: "B2" | "C1" | null, lang = "en") => nameOwnLevel(repo, { userId: 1, lang, from });
  return { rows, take, name };
}

/** Answers the whole test right up to a level and says "I don't know" above it. */
function answersUpTo(top: string | null, lang = "en"): string {
  let answers = "";
  for (let play = playPlacement(lang, ""); play?.status === "ask"; play = playPlacement(lang, answers)) {
    const [question] = play.questions;
    if (!question) break;
    const knows = top !== null && question.level <= top;
    answers += knows ? placementOptions(question).indexOf(question.answer) : "x";
  }
  return answers;
}

describe("the answers are the state", () => {
  it("asks what is left of a level, then the next level", () => {
    const start = playPlacement("en", "");
    expect(start).toMatchObject({ status: "ask", questions: [{ id: "en-A2-w1" }, {}, {}, {}, {}, { id: "en-A2-g2" }] });
    expect(playPlacement("en", "xxxx")).toMatchObject({ questions: [{ id: "en-A2-c1" }, { id: "en-A2-g2" }] });
    expect(playPlacement("en", "xxxxxx")).toMatchObject({ questions: [{ id: "en-A1-w1" }, {}, {}, {}, {}, {}] });
    expect(playPlacement("en", answersUpTo("C1").slice(0, 6))).toMatchObject({
      questions: [{ id: "en-B1-w1" }, {}, {}, {}, {}, {}],
    });
  });

  it("refuses what fits no test", () => {
    expect(playPlacement("en", "3")).toBeNull();
    expect(playPlacement("en", "xxxxxxxxxxxxx")).toBeNull();
    expect(playPlacement("xx", "")).toBeNull();
  });

  it.each(PLACEMENT_LANGUAGES)("%s: every level can be reached", (lang) => {
    expect(PLACEMENT_LEVELS.map((level) => playPlacement(lang, answersUpTo(level, lang)))).toMatchObject(
      PLACEMENT_LEVELS.map((from) => ({ status: "done", range: { from } })),
    );
    expect(playPlacement(lang, answersUpTo(null, lang))).toMatchObject({ range: { from: null, to: "A1" } });
  });

  it("does not always put the right answer in one place", () => {
    const places = PLACEMENT_LEVELS.flatMap((level) =>
      placementQuestions("en", level).map((question) => placementOptions(question).indexOf(question.answer)),
    );
    expect(new Set(places)).toEqual(new Set([0, 1, 2]));
  });
});

describe("taking the test", () => {
  it("stores the result once, with what was missed", async () => {
    const { rows, take } = memory();
    expect(await take("")).toMatchObject({ status: "ask" });
    expect(rows).toEqual([]);
    const done = { status: "done", range: { from: "A2", to: "B1" }, lean: "even" };
    expect(await take(answersUpTo("A2"))).toEqual(done);
    expect(await take(answersUpTo("A2"))).toEqual(done);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.missed).toEqual(["w1", "g1", "p1", "w2", "c1", "g2"].map((id) => `en-B1-${id}`));
  });

  it("opens again after a month, for each language by itself", async () => {
    const { rows, take } = memory();
    await take(answersUpTo("A2"));
    expect(await take("", { now: daysLater(29) })).toEqual({ status: "wait", until: daysLater(30) });
    expect(await take("", { now: daysLater(29), lang: "de" })).toMatchObject({ status: "ask" });
    expect(await take(answersUpTo("A2"), { now: daysLater(30) })).toMatchObject({ status: "done" });
    expect(rows).toHaveLength(2);
  });

  it("does not make a tester or an admin wait", async () => {
    for (const group of ["tester", "admin"] as const) {
      const { take } = memory();
      await take(answersUpTo("A2"), { group });
      expect(await take("", { group })).toMatchObject({ status: "ask" });
    }
  });

  it("lets a beginner skip it, and take it any day", async () => {
    const { rows, take } = memory();
    expect(await take(PLACEMENT_BEGINNER)).toEqual({ status: "done", lean: null, range: { from: null, to: "A1" } });
    expect(rows).toHaveLength(1);
    expect(await take("", { now: daysLater(1) })).toMatchObject({ status: "ask" });
  });

  it("refuses a language without a test", async () => {
    expect(await memory().take(PLACEMENT_BEGINNER, { lang: "xx" })).toBeNull();
  });
});

describe("naming one's own level", () => {
  it("counts from then on, whatever was found before, and only once", async () => {
    const { rows, take, name } = memory();
    await take(PLACEMENT_BEGINNER);
    expect(await name("B2")).toBe(true);
    expect(rows.at(-1)).toMatchObject({ from: "B2", to: "C1", missed: [] });
    await name("B2");
    expect(rows).toHaveLength(2);
    await name("C1");
    expect(rows.at(-1)).toMatchObject({ from: "C1", to: null });
    await name(null);
    expect(rows.at(-1)).toMatchObject({ from: null, to: "A1" });
  });

  it("opens the test to who never took it, and to nobody a month early", async () => {
    const untested = memory();
    await untested.name("B2");
    expect(await untested.take("")).toMatchObject({ status: "ask" });
    const tested = memory();
    await tested.take(answersUpTo("A2"));
    await tested.name("B2");
    expect(await tested.take("", { now: daysLater(1) })).toEqual({ status: "wait", until: daysLater(30) });
  });

  it("refuses a language without a test", async () => {
    const { rows, name } = memory();
    expect(await name("B2", "xx")).toBe(false);
    expect(rows).toEqual([]);
  });
});

describe("the result in words", () => {
  it("names the levels and no other figure", () => {
    const ranges = [
      { from: null, to: "A1" },
      { from: "A2", to: "B1" },
      { from: "C1", to: null },
    ] as const;
    const said = ranges.map((range) => placementSummary(range, "en"));
    expect(said.map(({ title }) => title)).toEqual([
      "You are at the start of the way to A1",
      "You are between A2 and B1",
      "You are at C1 or above",
    ]);
    for (const { title, text } of said) expect(`${title} ${text}`.replace(/[ABC][12]/g, "")).not.toMatch(/\d/);
  });
});

describe("words and grammar apart", () => {
  const result = (missed: string[], answers = "0".repeat(12)) =>
    ({ userId: 1, lang: "en", from: "A2", to: "B1", answers, missed, takenAt: NOW }) as const satisfies PlacementResult;
  it.each([
    ["grammar missed", ["en-A2-g1", "en-B1-g1", "en-B1-g2", "en-B1-w1"], "words", "A2"],
    ["words missed", ["en-A2-w1", "en-B1-w2", "en-B1-w3", "en-B1-c1", "en-B1-p1"], "grammar", "B1"],
    ["one of each", ["en-B1-g1", "en-B1-w1"], "even", "B1"],
    ["nothing missed", [], "even", "B1"],
  ] as const)("%s", (_name, missed, lean, level) => {
    const mine = result([...missed]);
    expect(placementLean(mine)).toBe(lean);
    expect(grammarLevel(mine)).toBe(level);
  });

  it("is said in words, and never of a level that was only named", async () => {
    expect(placementSummary({ from: "A2", to: "B1" }, "en", "words").text).toMatch(
      /Your words are ahead of your grammar\.$/,
    );
    const { rows, name } = memory();
    await name("B2");
    expect(rows.map(placementLean)).toEqual([null]);
    expect(rows.map(grammarLevel)).toEqual(["C1"]);
    expect(grammarLevel(undefined)).toBeNull();
  });
});
