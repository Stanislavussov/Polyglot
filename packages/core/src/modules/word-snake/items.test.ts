import { describe, expect, it } from "vitest";
import { isPlayable, snakeDifficulty, snakeItemKind, snakeTokens } from "./items.js";

describe("snakeTokens", () => {
  it("spells a single word letter by letter", () => {
    expect(snakeTokens("weather").map((t) => `${t.type}:${t.value}`)).toEqual([
      "letter:W",
      "letter:E",
      "letter:A",
      "letter:T",
      "letter:H",
      "letter:E",
      "letter:R",
    ]);
  });

  it("spells the first word of a phrase and gives every later word as one tile", () => {
    expect(snakeTokens("break the ice")).toEqual([
      { type: "letter", value: "B" },
      { type: "letter", value: "R" },
      { type: "letter", value: "E" },
      { type: "letter", value: "A" },
      { type: "letter", value: "K" },
      { type: "tile", value: "THE" },
      { type: "tile", value: "ICE" },
    ]);
  });

  it("keeps a one-letter word as a tile, never confusing it with a letter", () => {
    expect(snakeTokens("take a nap").filter((t) => t.value === "A")).toEqual([
      { type: "letter", value: "A" },
      { type: "tile", value: "A" },
    ]);
  });

  it("treats accented letters as one letter whichever way the text was typed", () => {
    const decomposed = "cafe\u0301";
    expect(snakeTokens(decomposed).map((t) => t.value)).toEqual(["C", "A", "F", "É"]);
  });
});

describe("snakeItemKind", () => {
  it("names an English verb followed only by particles a phrasal verb", () => {
    expect(snakeItemKind("give up", "en")).toBe("phrasal_verb");
    expect(snakeItemKind("look forward to", "en")).toBe("expression");
    expect(snakeItemKind("put up with", "en")).toBe("phrasal_verb");
  });

  it("names any other phrase an expression and a lone word a word", () => {
    expect(snakeItemKind("break the ice", "en")).toBe("expression");
    expect(snakeItemKind("weather", "en")).toBe("word");
  });

  it("calls phrasal verbs only in English", () => {
    expect(snakeItemKind("geht up", "de")).toBe("expression");
  });
});

describe("snakeDifficulty", () => {
  it("makes the board harder as the stated level rises", () => {
    const a = snakeDifficulty("A2");
    const b = snakeDifficulty("B1");
    const c = snakeDifficulty("C1");
    expect(a.maxLetters).toBeLessThan(b.maxLetters);
    expect(b.maxLetters).toBeLessThan(c.maxLetters);
    expect(a.decoys).toBeLessThan(b.decoys);
    expect(b.decoys).toBeLessThan(c.decoys);
    expect(a.autoHintAfterMisses).toBeLessThan(c.autoHintAfterMisses);
  });

  it("treats an unknown level as the default B1", () => {
    expect(snakeDifficulty("?")).toEqual(snakeDifficulty("B1"));
    expect(snakeDifficulty("b2")).toEqual(snakeDifficulty("B1"));
  });
});

describe("isPlayable", () => {
  const b1 = snakeDifficulty("B1");

  it("lets in words whose spelled part fits the level", () => {
    expect(isPlayable("weather", b1)).toBe(true);
    expect(isPlayable("neighbourhood", b1)).toBe(false);
    expect(isPlayable("neighbourhood".slice(0, 9), snakeDifficulty("C1"))).toBe(true);
    expect(isPlayable("bottle", snakeDifficulty("A1"))).toBe(true);
    expect(isPlayable("weather", snakeDifficulty("A1"))).toBe(false);
  });

  it("keeps out words too short to be a puzzle", () => {
    expect(isPlayable("go", b1)).toBe(false);
    expect(isPlayable("key", snakeDifficulty("C1"))).toBe(false);
  });

  it("keeps out sentences, punctuation and tiles too long to read", () => {
    expect(isPlayable("I would like a cup of tea", b1)).toBe(false);
    expect(isPlayable("don't", b1)).toBe(false);
    expect(isPlayable("well-known", b1)).toBe(false);
    expect(isPlayable("make decisions", b1)).toBe(false);
    expect(isPlayable("get along", b1)).toBe(true);
  });
});
