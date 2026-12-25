/**
 * Spec — taking several printed words together.
 *
 * 1. A selection grows word by word from the word it began with, in either direction.
 * 2. It stops at the end of a paragraph, at six words and at sixty letters: past that it is a sentence.
 * 3. Its text has no punctuation around it, and keeps what stands between its words.
 * 4. A phrase that wraps is marked with one box on each line.
 * 5. A number inside a phrase stays in it. A phrase never crosses a word that could not be read.
 * 6. A word broken at the end of a line is taken whole.
 */
import { describe, expect, it } from "vitest";
import { extendTo, grownBy, type PlacedWord, rangeBoxes, rangeText, readingOrder } from "./photo-selection";

/** Paragraphs of lines of words, each word 0.1 wide. */
function page(...paragraphs: string[][]): PlacedWord[] {
  let line = -1;
  return paragraphs.flatMap((lines, paragraph) =>
    lines.flatMap((text) => {
      line++;
      return text.split(" ").map((word, i) => ({
        text: word,
        line,
        paragraph,
        box: { x: i * 0.125, y: line * 0.125, width: 0.0625, height: 0.0625 },
      }));
    }),
  );
}

describe("extendTo", () => {
  const words = page(["I look forward", "to it."], ["Soup 5"]);

  it("grows both ways from the word it began with, over the end of a line", () => {
    expect(rangeText(words, extendTo(words, 1, 3))).toBe("look forward to");
    expect(rangeText(words, extendTo(words, 3, 1))).toBe("look forward to");
    expect(extendTo(words, 2, 2)).toEqual({ from: 2, to: 2 });
  });

  it("stops where the paragraph ends", () => {
    expect(extendTo(words, 3, 6)).toEqual({ from: 3, to: 4 });
    expect(extendTo(words, 5, 0)).toEqual({ from: 5, to: 5 });
  });

  it("stops before it becomes a sentence", () => {
    expect(extendTo(page(["a b c d e f g h"]), 1, 7)).toEqual({ from: 1, to: 6 });
    expect(extendTo(page([`${"x".repeat(40)} ${"y".repeat(19)} z`]), 0, 2)).toEqual({ from: 0, to: 1 });
  });
});

describe("grownBy", () => {
  const words = page(["look forward to"], ["Soup"]);

  it("offers the neighbour on each side, or nothing at the edge", () => {
    expect(grownBy(words, { from: 1, to: 1 }, "before")).toEqual({ from: 0, to: 1 });
    expect(grownBy(words, { from: 0, to: 0 }, "before")).toBeNull();
    expect(grownBy(words, { from: 2, to: 2 }, "after")).toBeNull();
    expect(grownBy(words, { from: 3, to: 3 }, "after")).toBeNull();
  });
});

describe("what a selection reads and covers", () => {
  it("drops the punctuation around it and keeps the one inside", () => {
    expect(rangeText(page(["(well, done)!"]), { from: 0, to: 1 })).toBe("well, done");
  });

  it("puts a word broken at the end of a line together again", () => {
    expect(rangeText(page(["more infor-", "mation here"]), { from: 1, to: 2 })).toBe("information");
    expect(rangeText(page(["Baden-", "Baden"]), { from: 0, to: 1 })).toBe("Baden- Baden");
    expect(rangeText(page(["a well- known"]), { from: 1, to: 2 })).toBe("well- known");
  });

  it("marks each line of a wrapped phrase", () => {
    expect(rangeBoxes(page(["I look forward", "to it"]), { from: 1, to: 3 })).toEqual([
      { x: 0.125, y: 0, width: 0.1875, height: 0.0625 },
      { x: 0, y: 0.125, width: 0.0625, height: 0.0625 },
    ]);
  });
});

describe("readingOrder", () => {
  const box = { x: 0, y: 0, width: 0.1, height: 0.1 };
  const read = (text: string, confidence = 90) => ({ text, box, confidence });

  it("keeps a number in the phrase around it", () => {
    const words = readingOrder([[[read("wait"), read("5"), read("minutes")]]]);
    expect(rangeText(words, extendTo(words, 0, 2))).toBe("wait 5 minutes");
  });

  it("ends a phrase at a word that could not be read", () => {
    const words = readingOrder([[[read("wait"), read("f1ve", 10), read("minutes")]]]);
    expect(extendTo(words, 0, 1)).toEqual({ from: 0, to: 0 });
  });
});
