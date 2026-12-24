import { beforeAll, describe, expect, it } from "vitest";
import { loadBooks, sayAnswer, sayClue, storyText } from "./books";
import { LOCK_LANGS } from "./sayings";
import { CLUES_PER_STORY, DENIALS, STORIES, STORY_OPTIONS } from "./stories";

beforeAll(() => loadBooks(LOCK_LANGS));

describe.each(LOCK_LANGS)("the book in %s", (lang) => {
  it.each(STORIES)("tells the whole of %s", (story) => {
    const text = storyText(story, lang);
    expect(text?.intro).toMatch(/\?$/);
    expect(text?.clues).toHaveLength(CLUES_PER_STORY);
    expect(text?.dials).toHaveLength(3);
    for (const { name, words, not } of text?.dials ?? []) {
      expect(name).toMatch(/^[¿\p{Lu}].*\?$/u);
      expect(new Set(words).size).toBe(STORY_OPTIONS);
      expect(not).toMatch(/\{x\}/);
    }
    const said = Array.from({ length: CLUES_PER_STORY + DENIALS }, (_, id) =>
      sayClue({ kind: "story", story, id }, lang),
    );
    // A capital, a full stop, no figures and nothing left unfilled; never the same sentence twice.
    expect(said.filter((sentence) => !/^\p{Lu}[^\d{}]+\.$/u.test(sentence))).toEqual([]);
    expect(new Set(said).size).toBe(said.length);
  });
});

describe("sayAnswer", () => {
  it("reads the words off the dials, and digits as words", () => {
    expect(sayAnswer("home", [3, 1, 3], "en")).toBe("the son · the cake · in the garage");
    expect(sayAnswer("numbers", [4, 7, 4], "en")).toBe("four, seven, four");
  });
});
