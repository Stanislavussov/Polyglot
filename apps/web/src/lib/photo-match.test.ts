/**
 * Spec — tying the AI's words to their places on the photo.
 *
 * 1. A picked word is found whatever its case, accents or punctuation; of repeats, the first is taken.
 * 2. A misread letter or two is forgiven in a long word, never in a short one; an exact match beats a close one.
 * 3. A tap takes the word under it, else the nearest one within reach, else nothing.
 * 4. A translation sits above its word, below when there is no room, inside the photo, and never covers
 *    another translation or another marked word; with no room at all it is left out.
 */
import { describe, expect, it } from "vitest";
import { fitWithin } from "../platform/photo-prepare";
import { type Box, findPrinted, type PrintedWord, placeLabels, wordAt } from "./photo-match";

const at = (x: number, y: number, width = 0.1, height = 0.05): Box => ({ x, y, width, height });
const word = (text: string, x = 0, y = 0): PrintedWord => ({ text, box: at(x, y) });

describe("findPrinted", () => {
  it("ignores case, accents and punctuation, and takes the first of repeats", () => {
    const first = word("Zastavku.", 0.1);
    expect(findPrinted("zastávku", [word("na"), first, word("zastávku", 0.5)])).toBe(first);
  });

  it("forgives misread letters in long words only", () => {
    const misread = word("zpozdeni".replace("z", "2"));
    expect(findPrinted("zpoždění", [misread])).toBe(misread);
    expect(findPrinted("les", [word("pes")])).toBeNull();
    expect(findPrinted("nemocnice", [word("polévka")])).toBeNull();
  });

  it("prefers an exact match to a close one before it", () => {
    const exact = word("koláče", 0.5);
    expect(findPrinted("koláče", [word("kolače2"), exact])).toBe(exact);
  });

  it("finds nothing for a word of punctuation only", () => {
    expect(findPrinted("…", [word("—")])).toBeNull();
  });
});

describe("wordAt", () => {
  const stage = { width: 1000, height: 1000 };
  const words = [word("a", 0.1, 0.1), word("b", 0.3, 0.1)];

  it("takes the word under the finger, the nearest within reach, or nothing", () => {
    expect(wordAt({ x: 150, y: 120 }, words, stage, 20)?.text).toBe("a");
    expect(wordAt({ x: 285, y: 120 }, words, stage, 20)?.text).toBe("b");
    expect(wordAt({ x: 150, y: 600 }, words, stage, 20)).toBeNull();
  });
});

describe("placeLabels", () => {
  const stage = { width: 1000, height: 1000 };
  const size = { width: 120, height: 30 };

  it("goes above the word, below at the top edge, and stays inside the photo", () => {
    const [above, below, edge] = placeLabels(
      [at(0.4, 0.5), at(0.4, 0), at(0.95, 0.8, 0.05)].map((box) => ({ box, size })),
      stage,
    );
    expect(above).toEqual({ x: 390, y: 468 });
    expect(below).toEqual({ x: 390, y: 52 });
    expect(edge?.x).toBe(880);
  });

  it("is left out at the top edge when nothing may stand below", () => {
    expect(placeLabels([{ box: at(0.4, 0), size, onlyAbove: true }], stage)).toEqual([null]);
  });

  it("never covers another translation or a marked word", () => {
    const boxes = [at(0.4, 0.5), at(0.45, 0.5), at(0.42, 0.5)];
    const spots = placeLabels(
      boxes.map((box) => ({ box, size })),
      stage,
    );
    expect(spots[0]?.y).toBeLessThan(500);
    expect(spots[1]?.y).toBeGreaterThan(550);
    expect(spots[2]).toBeNull();

    const [upper, lower] = placeLabels(
      [at(0.4, 0.47), at(0.4, 0.53)].map((box) => ({ box, size })),
      stage,
    );
    expect(upper?.y).toBeLessThan(470);
    expect(lower?.y).toBeGreaterThan(580);
  });
});

describe("fitWithin", () => {
  it("shrinks a big photo, keeps its shape and never enlarges a small one", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });
});
