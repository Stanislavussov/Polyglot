import { describe, expect, it } from "vitest";
import { QUICK_TARGETS, quickTargetFor } from "./mobile-dock";

describe("quick buttons", () => {
  it("offers translate, dictionary, review and expressions, in that order", () => {
    expect(QUICK_TARGETS).toEqual(["translate", "dictionary", "review", "expressions"]);
  });

  it("lights the button of the page the learner is on", () => {
    expect(quickTargetFor("translate")).toBe("translate");
    expect(quickTargetFor("review")).toBe("review");
    expect(quickTargetFor("expressions")).toBe("expressions");
  });

  it("keeps the dictionary lit while asking about one of its words", () => {
    expect(quickTargetFor("ask")).toBe("dictionary");
  });

  it("lights nothing on other pages", () => {
    expect(quickTargetFor("settings")).toBeNull();
    expect(quickTargetFor("grammar")).toBeNull();
    expect(quickTargetFor("mentor")).toBeNull();
  });
});
