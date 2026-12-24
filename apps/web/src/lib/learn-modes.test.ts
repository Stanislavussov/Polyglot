import { describe, expect, it } from "vitest";
import { ACTIVITY_GROUPS, activityGroups, GAMES, games, isGamesPage, isLearnPage } from "./learn-modes";

const NONE = { talk: false, liveTalk: false, english: false };
const TESTER = { ...NONE, talk: true };
const ADMIN = { ...TESTER, liveTalk: true };

const pages = (modes: readonly { page: string }[]) => modes.map((mode) => mode.page);

describe("learning modes", () => {
  it("lists every mode once", () => {
    const all = pages([...GAMES, ...ACTIVITY_GROUPS.flatMap((group) => group.modes)]);
    expect(new Set(all).size).toBe(all.length);
  });

  it("hides talk, lessons and mistakes from a learner who does not have them", () => {
    const shown = pages(activityGroups(NONE).flatMap((group) => group.modes));
    expect(shown).not.toContain("talk");
    expect(shown).not.toContain("lesson");
    expect(shown).not.toContain("mistakes");
    expect(shown).toContain("grammar");
  });

  it("shows a tester lessons and mistakes, but not the talk with the tutor", () => {
    const shown = pages(activityGroups(TESTER).flatMap((group) => group.modes));
    expect(shown).toEqual(expect.arrayContaining(["lesson", "mistakes"]));
    expect(shown).not.toContain("talk");
  });

  it("offers the talk with the tutor to nobody, the admin included, while its page stays a learning page", () => {
    const shown = pages(activityGroups(ADMIN).flatMap((group) => group.modes));
    expect(shown).toEqual(expect.arrayContaining(["lesson", "mistakes"]));
    expect(shown).not.toContain("talk");
    expect(isLearnPage("talk")).toBe(true);
  });
});

describe("the phrase run and the slope", () => {
  it("come first and last among the games for whoever learns English, and are not offered to anybody else", () => {
    expect(pages(games(NONE))).toEqual(["snake", "feed", "explain"]);
    expect(pages(games({ ...NONE, english: true }))).toEqual(["run", "snake", "feed", "explain", "slope"]);
  });
});

describe("kids mode", () => {
  it("is offered to everyone, a free learner too, and comes last", () => {
    expect(activityGroups(NONE).at(-1)?.key).toBe("kids");
    expect(activityGroups(TESTER).at(-1)?.key).toBe("kids");
  });
});

describe("games and activities", () => {
  it("never share a list: no game is among the activities", () => {
    const shown = activityGroups({ ...ADMIN, english: true });
    expect(shown.map((group) => group.key)).toEqual(["discover", "practice", "kids"]);
    expect(shown.flatMap((group) => group.modes).filter((mode) => isGamesPage(mode.page))).toEqual([]);
  });
});
