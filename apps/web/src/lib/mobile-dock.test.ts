import { describe, expect, it } from "vitest";
import { QUICK_TARGETS, quickTargetFor } from "./mobile-dock";

describe("quick buttons", () => {
  it("offers review, dictionary, translate in the middle, games and activities, in that order", () => {
    expect(QUICK_TARGETS).toEqual(["review", "dictionary", "translate", "games", "learn"]);
  });

  it("lights the button of the page the learner is on", () => {
    expect(quickTargetFor("translate")).toBe("translate");
    expect(quickTargetFor("review")).toBe("review");
  });

  it("keeps the dictionary lit while asking about one of its words", () => {
    expect(quickTargetFor("ask")).toBe("dictionary");
  });

  it("keeps Activities lit on its page and in every activity", () => {
    for (const page of ["learn", "pick", "grammar", "mentor", "expressions", "talk", "kids"] as const) {
      expect(quickTargetFor(page)).toBe("learn");
    }
  });

  it("keeps Games lit on its page and in every game", () => {
    for (const page of ["games", "snake", "feed", "explain", "run", "slope", "lock", "radio"] as const) {
      expect(quickTargetFor(page)).toBe("games");
    }
  });

  it("lights nothing on other pages", () => {
    expect(quickTargetFor("settings")).toBeNull();
    expect(quickTargetFor("progress")).toBeNull();
  });
});
