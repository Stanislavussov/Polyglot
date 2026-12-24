import { describe, expect, it } from "vitest";
import { QUICK_TARGETS, quickTargetFor } from "./mobile-dock";

describe("quick buttons", () => {
  it("offers translate, dictionary, review and learning, in that order", () => {
    expect(QUICK_TARGETS).toEqual(["translate", "dictionary", "review", "learn"]);
  });

  it("lights the button of the page the learner is on", () => {
    expect(quickTargetFor("translate")).toBe("translate");
    expect(quickTargetFor("review")).toBe("review");
  });

  it("keeps the dictionary lit while asking about one of its words", () => {
    expect(quickTargetFor("ask")).toBe("dictionary");
  });

  it("keeps Learn lit on its page and in every mode, games included", () => {
    for (const page of [
      "learn",
      "pick",
      "snake",
      "feed",
      "explain",
      "run",
      "slope",
      "grammar",
      "mentor",
      "expressions",
      "talk",
    ] as const) {
      expect(quickTargetFor(page)).toBe("learn");
    }
  });

  it("lights nothing on other pages", () => {
    expect(quickTargetFor("settings")).toBeNull();
    expect(quickTargetFor("progress")).toBeNull();
  });
});
