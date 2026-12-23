/**
 * Spec — the ready-made words a game falls back on:
 *
 * 1. Every level gives at least 100 words for every pair of the app's languages, phrases among them.
 * 2. In one language no two rows share a text: a game shows another row's translation as the wrong
 *    answer, so it must really be wrong.
 * 3. Every cell is filled and written in its language's alphabet.
 * 4. An unknown level plays at B1; a language without a set, or a pair of one language, gives nothing.
 * 5. A word is found by its id whatever its level; an id nobody wrote finds nothing.
 */
import { describe, expect, it } from "vitest";
import { getSupportedLangs } from "../i18n/i18n.js";
import { findStarterWord, starterWords } from "./starter-words.js";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LANGS: readonly string[] = getSupportedLangs();
const CYRILLIC = new Set(["ru", "uk", "kk"]);
const otherThan = (lang: string) => LANGS.find((l) => l !== lang) as string;
const allTexts = (lang: string) => LEVELS.flatMap((level) => starterWords(level, lang, otherThan(lang)));

describe("starterWords", () => {
  it.each(LEVELS)("gives %s learners enough words and phrases in every language", (level) => {
    for (const lang of LANGS) {
      const words = starterWords(level, lang, otherThan(lang));
      expect(words.length).toBeGreaterThanOrEqual(100);
      expect(words.some((w) => w.kind === "phrase")).toBe(true);
    }
  });

  it.each(LANGS)("never repeats a text in %s", (lang) => {
    const texts = allTexts(lang).map((w) => w.text.toLowerCase());
    expect(texts.filter((text, i) => texts.indexOf(text) !== i)).toEqual([]);
  });

  it.each(LANGS)("writes every %s cell in its own alphabet", (lang) => {
    const allowed = CYRILLIC.has(lang) ? /^[\p{Script=Cyrillic}'’ʼ -]+$/u : /^[\p{Script=Latin}'’ -]+$/u;
    expect(allTexts(lang).filter((w) => !allowed.test(w.text))).toEqual([]);
  });

  it("pairs the learned language with the native one", () => {
    expect(starterWords("A1", "de", "ru")).toContainEqual({
      id: "house",
      kind: "word",
      pos: "noun",
      text: "das Haus",
      translation: "дом",
    });
  });

  it("finds a word by its id", () => {
    expect(findStarterWord("house", "de", "ru")).toMatchObject({ text: "das Haus", translation: "дом" });
    expect(findStarterWord("no such word", "de", "ru")).toBeNull();
  });

  it("plays an unknown level at B1 and has nothing for a pair it cannot make", () => {
    expect(starterWords("", "en", "ru")).toEqual(starterWords("B1", "en", "ru"));
    expect(starterWords("A1", "ja", "ru")).toEqual([]);
    expect(starterWords("A1", "en", "en")).toEqual([]);
  });
});
