import { describe, expect, it } from "vitest";
import { featuredModes, LEARN_MODE_GROUPS, learnModes } from "./learn-modes";

const NONE = { talk: false, kids: false };
const pages = (modes: readonly { page: string }[]) => modes.map((mode) => mode.page);

describe("learning modes", () => {
  it("lists every mode once", () => {
    const all = pages(LEARN_MODE_GROUPS.flatMap((group) => group.modes));
    expect(new Set(all).size).toBe(all.length);
  });

  it("hides talk, lessons and mistakes from a learner who does not have them", () => {
    const shown = pages(learnModes(NONE).flatMap((group) => group.modes));
    expect(shown).not.toContain("talk");
    expect(shown).not.toContain("lesson");
    expect(shown).not.toContain("mistakes");
    expect(shown).toContain("snake");
  });

  it("shows them to a learner who does", () => {
    expect(pages(learnModes({ ...NONE, talk: true }).flatMap((group) => group.modes))).toEqual(
      expect.arrayContaining(["talk", "lesson", "mistakes"]),
    );
  });
});

describe("kids mode", () => {
  it("is offered last, and only to a learner who has it", () => {
    expect(learnModes(NONE).map((group) => group.key)).not.toContain("kids");
    expect(learnModes({ ...NONE, kids: true }).at(-1)?.key).toBe("kids");
  });
});

describe("the Learn sheet", () => {
  it("puts the game and word pick on top", () => {
    expect(pages(featuredModes(learnModes(NONE)))).toEqual(["snake", "pick"]);
  });

  it("never repeats a featured mode in the list below, nor leaves a heading with nothing under it", () => {
    const rest = learnModes(NONE, { withoutFeatured: true });
    expect(pages(rest.flatMap((group) => group.modes))).toEqual([
      "feed",
      "expressions",
      "videos",
      "articles",
      "grammar",
      "mentor",
    ]);
    expect(rest.map((group) => group.key)).toEqual(["play", "discover", "practice"]);
  });
});
