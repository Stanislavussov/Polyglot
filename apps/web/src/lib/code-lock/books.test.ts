import { CLUES_PER_STORY, DENIALS, LOCK_LANGS, STORIES, STORY_DIALS, STORY_OPTIONS } from "@polyglot/core/lock-books";
import { beforeAll, describe, expect, it } from "vitest";
import { type LockBooks, lockWords, sayAnswer, sayClue, storyText } from "./books";

let books: LockBooks = {};
beforeAll(async () => {
  const read = async (lang: string) => (await import(`@polyglot/core/lock-books/${lang}.json`)).default;
  books = Object.fromEntries(await Promise.all(LOCK_LANGS.map(async (lang) => [lang, await read(lang)])));
});

it("has twelve riddles", () => {
  expect(STORIES).toHaveLength(12);
});

describe.each(LOCK_LANGS)("the book in %s", (lang) => {
  it.each(STORIES)("tells the whole of %s", (story) => {
    const text = storyText(books, story, lang);
    expect(text?.intro).toMatch(/\?$/);
    expect(text?.ending).toMatch(/^\p{Lu}[^\d{}]+\.$/u);
    expect(text?.clues).toHaveLength(CLUES_PER_STORY);
    expect(text?.dials).toHaveLength(3);
    for (const { name, words, dictionary, not } of text?.dials ?? []) {
      expect(name).toMatch(/^[¿\p{Lu}].*\?$/u);
      for (const list of [words, dictionary]) {
        expect(list).toHaveLength(STORY_OPTIONS);
        expect(new Set(list.filter((word) => word.trim() !== "")).size).toBe(STORY_OPTIONS);
      }
      expect(not).toMatch(/\{x\}/);
    }
    const said = Array.from({ length: CLUES_PER_STORY + DENIALS }, (_, id) =>
      sayClue(books, { kind: "story", story, id }, lang),
    );
    // A capital, a full stop, no figures and nothing left unfilled; never the same sentence twice.
    expect(said.filter((sentence) => !/^\p{Lu}[^\d{}]+\.$/u.test(sentence))).toEqual([]);
    expect(new Set(said).size).toBe(said.length);
  });

  it("holds every word of its locks once and as a dictionary would", () => {
    const words = STORIES.flatMap((story) => lockWords(books, story, { lang, into: "en", savable: true }));
    expect(words.filter(({ text }) => text === "" || text !== text.trim())).toEqual([]);
    expect(new Set(words.map(({ text }) => text)).size).toBe(STORIES.length * STORY_DIALS.length * STORY_OPTIONS);
    // Only German keeps the article, as in the ready-made words. "A week ago" and "il y a un mois" have none to lose.
    const article = /^(der|die|das|the|an?|el|la|los|las|le|les|il|lo|gli|os?|as) /i;
    const nouns = words.filter(({ id }) => !id.includes("-doctor-1-") && !id.endsWith("-work-2-3"));
    expect(nouns.filter(({ text }) => article.test(text) !== (lang === "de"))).toEqual([]);
  });
});

describe("sayAnswer", () => {
  it("reads the words off the dials, and digits as words", () => {
    expect(sayAnswer(books, "home", [3, 1, 3], "en")).toBe("the son · the cake · in the garage");
    expect(sayAnswer(books, "numbers", [4, 7, 4], "en")).toBe("four, seven, four");
  });
});

describe("lockWords", () => {
  it("names each word to the server, in the learner's own language too", () => {
    expect(lockWords(books, "home", { lang: "de", into: "ru", savable: true })[8]).toEqual({
      id: "de-home-2-0",
      lang: "de",
      text: "die Küche",
      meaning: { lang: "ru", text: "кухня" },
      savable: true,
    });
    expect(lockWords(books, "home", { lang: "de", into: "de", savable: false })[0]).toEqual({
      id: "de-home-0-0",
      lang: "de",
      text: "die Großmutter",
      savable: false,
    });
  });
});
