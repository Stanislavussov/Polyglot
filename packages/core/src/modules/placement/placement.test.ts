import { describe, expect, it } from "vitest";
import { nextPlacementLevel, PLACEMENT_PASS, type PlacementBlock, placementRange } from "./placement.js";
import { openPlacementQuestion, PLACEMENT_LANGUAGES, PLACEMENT_LEVELS, placementQuestions } from "./questions.js";

/** Takes the whole test as a learner who passes every level up to `knows`. */
function take(knows: number): PlacementBlock[] {
  const blocks: PlacementBlock[] = [];
  for (let level = nextPlacementLevel(blocks); level; level = nextPlacementLevel(blocks)) {
    blocks.push({ level, correct: PLACEMENT_LEVELS.indexOf(level) <= knows ? 4 : 3 });
  }
  return blocks;
}

describe("entry test", () => {
  it.each([
    [-1, ["A2", "A1"], { from: null, to: "A1" }],
    [0, ["A2", "A1"], { from: "A1", to: "A2" }],
    [1, ["A2", "B1"], { from: "A2", to: "B1" }],
    [2, ["A2", "B1", "B2"], { from: "B1", to: "B2" }],
    [4, ["A2", "B1", "B2", "C1"], { from: "C1", to: null }],
  ])("a learner who knows level %i is asked %j and stands at %j", (knows, asked, range) => {
    const blocks = take(knows);
    expect(blocks.map((block) => block.level)).toEqual(asked);
    expect(placementRange(blocks)).toEqual(range);
  });

  it("has a test in all eleven languages", () => {
    expect([...PLACEMENT_LANGUAGES].sort()).toEqual(["cs", "de", "en", "es", "fr", "it", "kk", "pl", "pt", "ru", "uk"]);
    expect(placementQuestions("xx", "A1")).toEqual([]);
    expect(openPlacementQuestion("xx", "A1")).toBeNull();
  });

  it.each(
    PLACEMENT_LANGUAGES.flatMap((lang) => PLACEMENT_LEVELS.map((level) => [lang, level] as const)),
  )("%s %s: words, a collocation, a phrase and grammar, more of it at the top", (lang, level) => {
    const questions = placementQuestions(lang, level);
    const kinds = questions.map(({ id }) => id.split("-")[2]).sort();
    const top = level === "B2" || level === "C1";
    expect(kinds).toEqual(top ? ["c1", "g1", "g2", "g3", "p1", "w1"] : ["c1", "g1", "g2", "p1", "w1", "w2"]);
    // Words and phrases alone do not make a B2 or a C1.
    if (top) expect(kinds.filter((kind) => !kind.startsWith("g")).length).toBeLessThan(PLACEMENT_PASS);
    for (const question of questions) {
      expect(question.sentence.split("___")).toHaveLength(2);
      const options = [question.answer, ...question.wrong];
      expect(new Set(options).size).toBe(3);
      for (const option of options) expect(option.trim()).toMatch(/\S/);
    }
    expect(openPlacementQuestion(lang, level)).toMatch(/\S/);
  });
});
