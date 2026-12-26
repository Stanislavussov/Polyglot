/**
 * Spec — help with a word anywhere on the site:
 *
 * 1. A tap takes the whole word, also from its edge; a tap between words takes none.
 * 2. The arrow keys go from word to word over punctuation and stay at the ends.
 * 3. A selection is helped with when it is a word or a short phrase; a long one is there to be copied.
 * 4. Text in the learner's own language is left alone. Without a mark only another script tells it apart.
 */
import { describe, expect, it } from "vitest";
import { isForeign, isShortEnough, wordAt, wordBeside } from "./word-help";

const text = "It didn't snow, luckily.";
const said = (span: { start: number; end: number } | null) => span && text.slice(span.start, span.end);

describe("the word meant", () => {
  it.each([
    [0, "It"],
    [5, "didn't"],
    [14, "snow"],
    [15, null],
    [24, null],
  ])("a tap at %i takes %s", (offset, word) => {
    expect(said(wordAt(text, offset, "en"))).toBe(word);
  });

  it("walks by the arrow keys and stays at the ends", () => {
    const first = wordBeside(text, "en", null, 1);
    expect(said(first)).toBe("It");
    expect(said(wordBeside(text, "en", first, -1))).toBe("It");
    const snow = wordAt(text, 12, "en");
    const last = wordBeside(text, "en", snow, 1);
    expect(said(last)).toBe("luckily");
    expect(said(wordBeside(text, "en", last, 1))).toBe("luckily");
    expect(said(wordBeside(text, "en", snow, -1))).toBe("didn't");
  });
});

describe("what is helped with", () => {
  it.each([
    ["snow", true],
    ["to look forward to", true],
    ["2027", false],
    ["", false],
    ["I was looking at my phone, so I didn't see the dog at my door.", false],
  ])("%j: %s", (selection, expected) => {
    expect(isShortEnough(selection)).toBe(expected);
  });

  it.each([
    ["dog", "en", "ru", "ru", true],
    ["dog", "en-GB", "en", "cs", false],
    ["pes", null, "ru", "ru", true],
    ["собака", null, "ru", "ru", false],
    ["pes", null, "en", "en", false],
  ])("%s marked %s for a native %s on a page in %s: %s", (word, marked, native, page, expected) => {
    expect(isForeign(word, marked, native, page)).toBe(expected);
  });
});
