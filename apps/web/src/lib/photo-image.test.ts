/**
 * Spec — a photo's translations over the photo: one printed line stays one line, as large as the original, and may run
 * over the empty paper beside it; a paragraph keeps its own width.
 */
import { describe, expect, it } from "vitest";
import { drawnBlocks, type Picture, placedBlocks } from "./photo-image";
import type { Measure } from "./photo-overlay";

/** Every letter half as wide as it is tall. */
const measure: Measure = (text) => text.length * 0.5;
const SIDE = 200;
const blank: Picture = {
  width: SIDE,
  height: SIDE,
  pixels: ({ width, height } = { x: 0, y: 0, width: SIDE, height: SIDE }) => ({
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4).fill(255),
  }),
};
const draw = (text: string, translation: string, box = { x: 0.1, y: 0.5, width: 0.2, height: 0.1 }) => {
  const placed = placedBlocks(blank, [{ text, translation, box }]);
  return drawnBlocks(blank, placed, 1000, measure)[0]!;
};

describe("drawnBlocks", () => {
  it("lets a longer translation of one line run on at the size of the original", () => {
    const short = draw("Exit", "Exit");
    const long = draw("Exit", "Way out here");
    expect(long.text).toBe("Way out here");
    expect(long.box.width).toBeGreaterThan(short.box.width);
    expect(long.fontSize).toBe(short.fontSize);
  });

  it("keeps the width of a paragraph", () => {
    const box = { x: 0.1, y: 0.3, width: 0.3, height: 0.3 };
    const words = "a paragraph of quite many words that take several lines";
    const same = draw(words, words, box);
    const longer = draw(words, `${words}, and then some more of them`, box);
    expect(same.text).toContain("\n");
    expect(longer.box.width).toBe(same.box.width);
  });

  it("draws nothing before the photo has a size, nor without the photo's pixels", () => {
    const block = { text: "Exit", translation: "Exit", box: { x: 0, y: 0, width: 0.5, height: 0.1 } };
    expect(drawnBlocks(blank, placedBlocks(blank, [block]), 0, measure)).toEqual([]);
    expect(placedBlocks({ ...blank, pixels: () => null }, [block])).toEqual([]);
  });
});
