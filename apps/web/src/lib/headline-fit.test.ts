/**
 * Spec — a headword and its speaker button share one line.
 *
 * 1. The last word travels with the button: everything before it may wrap, the last word never
 *    leaves the button's line.
 * 2. Only a headline that opts in (the review card's single big word) shrinks when the last word and
 *    the button do not fit a whole line: just enough to fit, down to a floor; past the floor the word
 *    may break instead of shrinking further.
 * 3. Every other headline keeps its size from the type scale — translations side by side on one card
 *    never differ in size — and the button moves under the word instead.
 */
import { describe, expect, it } from "vitest";
import { HEADLINE_MIN_SCALE, headlineLayout, headlineScale, splitLastWord } from "./headline-fit";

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

describe("headlineScale", () => {
  it("keeps the size when the word fits", () => {
    expect(headlineScale(150, 140)).toBe(1);
  });

  it("shrinks just enough for an overflowing word", () => {
    const scale = headlineScale(148, 175);
    expect(scale).not.toBeNull();
    expect(scale! * 175).toBeLessThanOrEqual(148);
    expect(scale).toBeGreaterThan(0.8);
  });

  it("gives up shrinking below the floor so a very long word can break", () => {
    expect(headlineScale(100, 100 / HEADLINE_MIN_SCALE + 50)).toBeNull();
  });

  it("does nothing before layout has a width", () => {
    expect(headlineScale(0, 0)).toBe(1);
  });
});

describe("headlineLayout", () => {
  it("keeps the word and the button on one line when they fit", () => {
    expect(headlineLayout(150, 140, false)).toEqual({ scale: 1, layout: "inline" });
    expect(headlineLayout(150, 140, true)).toEqual({ scale: 1, layout: "inline" });
  });

  it("moves the button under an overflowing word instead of shrinking it", () => {
    expect(headlineLayout(148, 175, false)).toEqual({ scale: 1, layout: "wrap" });
  });

  it("shrinks an overflowing word only when the headline opts in", () => {
    const fit = headlineLayout(148, 175, true);
    expect(fit.layout).toBe("inline");
    expect(fit.scale).toBe(headlineScale(148, 175));
  });

  it("breaks an opted-in word that would shrink below the floor", () => {
    expect(headlineLayout(100, 100 / HEADLINE_MIN_SCALE + 50, true)).toEqual({ scale: 1, layout: "broken" });
  });
});
