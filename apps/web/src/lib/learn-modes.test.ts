import { describe, expect, it } from "vitest";
import { featuredModes, LEARN_MODE_GROUPS, learnModes } from "./learn-modes";

const NONE = { talk: false, liveTalk: false, english: false };
const TESTER = { ...NONE, talk: true };
const ADMIN = { ...TESTER, liveTalk: true };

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

  it("shows a tester lessons and mistakes, but not the talk with the tutor", () => {
    const shown = pages(learnModes(TESTER).flatMap((group) => group.modes));
    expect(shown).toEqual(expect.arrayContaining(["lesson", "mistakes"]));
    expect(shown).not.toContain("talk");
  });

  it("shows the admin all of them", () => {
    expect(pages(learnModes(ADMIN).flatMap((group) => group.modes))).toEqual(
      expect.arrayContaining(["talk", "lesson", "mistakes"]),
    );
  });
});

describe("the phrase run", () => {
  it("is offered among the games to whoever learns English, and to nobody else", () => {
    const games = (english: boolean) => pages(learnModes({ ...NONE, english })[0]?.modes ?? []);
    expect(games(false)).toEqual(["snake", "feed"]);
    expect(games(true)).toEqual(["snake", "feed", "run"]);
  });
});

describe("kids mode", () => {
  it("is offered to everyone, a free learner too, and comes last", () => {
    expect(learnModes(NONE).at(-1)?.key).toBe("kids");
    expect(learnModes(TESTER).at(-1)?.key).toBe("kids");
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
      "kids",
    ]);
    expect(rest.map((group) => group.key)).toEqual(["play", "discover", "practice", "kids"]);
  });
});
