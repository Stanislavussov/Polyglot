import { isLockLang, LOCK_LANGS } from "@polyglot/core/lock-books";
import { describe, expect, it } from "vitest";
import type { Clue } from "./clues";
import { NUMBERS } from "./numbers";
import { say, sayCode } from "./sayings";

const ONE_OF_EACH: Clue[] = [
  { kind: "is", place: 1, digit: 4 },
  { kind: "has", digit: 8 },
  { kind: "hasNot", digit: 0 },
  { kind: "sum", total: 15 },
  { kind: "parity", place: 2, even: false },
  { kind: "pair", end: "last", value: 47 },
  { kind: "compare", place: 0, than: 2, greater: false },
  { kind: "twice", place: 0, than: 1 },
  { kind: "more", place: 1, than: 0, by: 2 },
  { kind: "same", place: 0, than: 2 },
  { kind: "either", place: 1, digits: [1, 7] },
  { kind: "neither", place: 1, digits: [3, 6] },
  { kind: "range", place: 0, above: 2, below: 6 },
  { kind: "largest", place: 2 },
  { kind: "onlyParity", even: true },
  { kind: "different" },
];

describe("number words", () => {
  it.each([
    ["en", 47, "forty-seven"],
    ["de", 21, "einundzwanzig"],
    ["de", 47, "siebenundvierzig"],
    ["fr", 21, "vingt et un"],
    ["fr", 71, "soixante et onze"],
    ["fr", 80, "quatre-vingts"],
    ["fr", 81, "quatre-vingt-un"],
    ["fr", 97, "quatre-vingt-dix-sept"],
    ["es", 22, "veintidós"],
    ["es", 47, "cuarenta y siete"],
    ["it", 28, "ventotto"],
    ["it", 33, "trentatré"],
    ["it", 41, "quarantuno"],
    ["pt", 47, "quarenta e sete"],
    ["ru", 40, "сорок"],
    ["cs", 99, "devadesát devět"],
    ["kk", 11, "он бір"],
    ["kk", 90, "тоқсан"],
  ] as const)("%s says %i as %s", (lang, value, word) => {
    expect(NUMBERS[lang](value)).toBe(word);
  });

  it.each(LOCK_LANGS)("%s has a different word for every number to 99", (lang) => {
    const words = Array.from({ length: 100 }, (_, value) => NUMBERS[lang](value));
    expect(words.filter((word) => /undefined|\d/.test(word) || word.trim() === "")).toEqual([]);
    expect(new Set(words).size).toBe(100);
  });
});

describe("say", () => {
  it.each(LOCK_LANGS)("%s says every kind of clue as a sentence", (lang) => {
    // Kept as a snapshot so a change of wording is read by a person.
    expect(ONE_OF_EACH.map((clue) => say(clue, lang))).toMatchSnapshot();
  });

  it.each(LOCK_LANGS)("%s never writes a digit as a figure: reading the word is the exercise", (lang) => {
    for (const clue of ONE_OF_EACH) expect(say(clue, lang)).toMatch(/^\p{Lu}[^\d]+\.$/u);
  });

  it("minds the small words around a numeral", () => {
    expect(say({ kind: "has", digit: 8 }, "en")).toBe("There is an eight in the code.");
    expect(say({ kind: "has", digit: 0 }, "it")).toBe("Nel codice c’è uno zero.");
    expect(say({ kind: "more", place: 0, than: 1, by: 2 }, "pt")).toContain("duas unidades");
    expect(say({ kind: "range", place: 0, above: 3, below: 6 }, "kk")).toBe(
      "Бірінші цифр үштен үлкен, бірақ алтыдан кіші.",
    );
  });
});

it("reads a code out digit by digit", () => {
  expect(sayCode([4, 7, 4], "de")).toBe("vier, sieben, vier");
});

it("knows which languages it can speak", () => {
  expect(LOCK_LANGS).toHaveLength(11);
  expect(isLockLang("cs")).toBe(true);
  expect(isLockLang("sk")).toBe(false);
});
