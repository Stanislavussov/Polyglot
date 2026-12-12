/**
 * Spec — a headword and its button (speaker, part-of-speech badge) share one line.
 *
 * 1. The last word travels with the button: everything before it may wrap, the last word never
 *    leaves the button's line.
 * 2. When the last word and the button do not fit even a whole line, the button moves under the
 *    word. The word keeps its size from the type scale, so translations side by side never differ.
 */
import { describe, expect, it } from "vitest";
import { headlineLayout, splitLastWord } from "./headline-fit";

describe("splitLastWord", () => {
  it("keeps a single word whole", () => {
    expect(splitLastWord("Contemplate")).toEqual({ lead: "", tail: "Contemplate" });
  });

  it("splits a phrase before its last word, keeping the space with the lead", () => {
    expect(splitLastWord("take it easy")).toEqual({ lead: "take it ", tail: "easy" });
  });

  it("ignores trailing spaces", () => {
    expect(splitLastWord("look up  ")).toEqual({ lead: "look ", tail: "up" });
  });
});

describe("headlineLayout", () => {
  it("keeps the word and the button on one line when they fit", () => {
    expect(headlineLayout(150, 140)).toBe("inline");
  });

  it("moves the button under a word too long to share its line", () => {
    expect(headlineLayout(148, 175)).toBe("wrap");
  });

  it("does nothing before layout has a width", () => {
    expect(headlineLayout(0, 0)).toBe("inline");
  });
});
