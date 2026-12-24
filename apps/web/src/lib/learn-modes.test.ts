import { describe, expect, it } from "vitest";
import { isLearnPage, LEARN_MODE_GROUPS, learnModes } from "./learn-modes";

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

  it("offers the talk with the tutor to nobody, the admin included, while its page stays a learning page", () => {
    const shown = pages(learnModes(ADMIN).flatMap((group) => group.modes));
    expect(shown).toEqual(expect.arrayContaining(["lesson", "mistakes"]));
    expect(shown).not.toContain("talk");
    expect(isLearnPage("talk")).toBe(true);
  });
});

describe("the phrase run and the slope", () => {
  it("come first and last among the games for whoever learns English, and are not offered to anybody else", () => {
    const games = (english: boolean) => pages(learnModes({ ...NONE, english })[0]?.modes ?? []);
    expect(games(false)).toEqual(["snake", "feed", "explain"]);
    expect(games(true)).toEqual(["run", "snake", "feed", "explain", "slope"]);
  });
});

describe("kids mode", () => {
  it("is offered to everyone, a free learner too, and comes last", () => {
    expect(learnModes(NONE).at(-1)?.key).toBe("kids");
    expect(learnModes(TESTER).at(-1)?.key).toBe("kids");
  });
});

describe("games", () => {
  it("are one group of their own, ahead of the rest", () => {
    const [first, ...rest] = learnModes(NONE);
    expect(first?.key).toBe("play");
    expect(pages(first?.modes ?? [])).toEqual(["snake", "feed", "explain"]);
    expect(rest.map((group) => group.key)).toEqual(["discover", "practice", "kids"]);
  });
});
