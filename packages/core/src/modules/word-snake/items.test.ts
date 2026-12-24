import { describe, expect, it } from "vitest";
import { isPlayable, type SnakeDifficulty, snakeDifficulty, snakeItemKind, snakeTokens, spelledText } from "./items.js";

describe("snakeTokens", () => {
  it("spells a single word letter by letter", () => {
    expect(snakeTokens({ answer: "weather", kind: "word" }).map((t) => `${t.type}:${t.value}`)).toEqual([
      "letter:W",
      "letter:E",
      "letter:A",
      "letter:T",
      "letter:H",
      "letter:E",
      "letter:R",
    ]);
  });

  it("spells the longest word of a phrase and gives every other word as one tile", () => {
    expect(snakeTokens({ answer: "break the ice", kind: "expression" })).toEqual([
      { type: "letter", value: "B" },
      { type: "letter", value: "R" },
      { type: "letter", value: "E" },
      { type: "letter", value: "A" },
      { type: "letter", value: "K" },
      { type: "tile", value: "the" },
      { type: "tile", value: "ice" },
    ]);
  });

  it("spells the noun, not its article, and keeps the article's own spelling on the tile", () => {
    expect(snakeTokens({ answer: "das Haus", kind: "expression" })).toEqual([
      { type: "tile", value: "das" },
      { type: "letter", value: "H" },
      { type: "letter", value: "A" },
      { type: "letter", value: "U" },
      { type: "letter", value: "S" },
    ]);
  });

  it("spells the verb of a phrasal verb even when its particle is longer", () => {
    const tokens = snakeTokens({ answer: "get along", kind: "phrasal_verb" });
    expect(tokens.map((t) => t.value)).toEqual(["G", "E", "T", "along"]);
  });

  it("keeps a one-letter word as a tile, never confusing it with a letter", () => {
    expect(
      snakeTokens({ answer: "take a nap", kind: "expression" }).filter((t) => t.value.toUpperCase() === "A"),
    ).toEqual([
      { type: "letter", value: "A" },
      { type: "tile", value: "a" },
    ]);
  });

  it("treats accented letters as one letter whichever way the text was typed", () => {
    const decomposed = "cafe\u0301";
    expect(snakeTokens({ answer: decomposed, kind: "word" }).map((t) => t.value)).toEqual(["C", "A", "F", "É"]);
  });
});

describe("letter case", () => {
  const whole = (answer: string, languageCode: string) => {
    const item = { answer, kind: snakeItemKind(answer, languageCode) };
    return spelledText(item, snakeTokens(item));
  };

  it.each([
    ["das Haus", "de"],
    ["Straße", "de"],
    ["McDonald", "en"],
    ["give up", "en"],
    ["Break the ice", "en"],
    ["Česko", "cs"],
    ["λόγος", "el"],
  ])("writes the finished %s exactly as the dictionary does", (answer, languageCode) => {
    expect(whole(answer, languageCode)).toBe(answer);
  });

  it("gives ß one tile of its own, not two S", () => {
    expect(snakeTokens({ answer: "Straße", kind: "word" }).map((t) => t.value)).toEqual(["S", "T", "R", "A", "ß", "E"]);
  });

  it("gives a wrong letter the case of its place, and small letters past the end", () => {
    const item = { answer: "das Haus", kind: "expression" as const };
    const L = (value: string) => ({ type: "letter" as const, value });
    expect(spelledText(item, [{ type: "tile", value: "die" }, L("K"), L("A")])).toBe("die Ka");
    expect(spelledText(item, [L("H"), L("A"), L("U"), L("S"), L("T")])).toBe("Haust");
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
  const plays = (answer: string, difficulty: SnakeDifficulty) =>
    isPlayable({ answer, kind: snakeItemKind(answer, "en") }, difficulty);
  const b1 = snakeDifficulty("B1");

  it("lets in words whose spelled part fits the level", () => {
    expect(plays("weather", b1)).toBe(true);
    expect(plays("neighbourhood", b1)).toBe(false);
    expect(plays("neighbourhood".slice(0, 9), snakeDifficulty("C1"))).toBe(true);
    expect(plays("bottle", snakeDifficulty("A1"))).toBe(true);
    expect(plays("weather", snakeDifficulty("A1"))).toBe(false);
  });

  it("keeps out words too short to be a puzzle", () => {
    expect(plays("go", b1)).toBe(false);
    expect(plays("key", snakeDifficulty("C1"))).toBe(false);
  });

  it("keeps out sentences, punctuation and tiles too long to read", () => {
    expect(plays("I would like a cup of tea", b1)).toBe(false);
    expect(plays("I like green tea", b1)).toBe(false);
    expect(plays("break the ice", b1)).toBe(true);
    expect(plays("don't", b1)).toBe(false);
    expect(plays("well-known", b1)).toBe(false);
    expect(plays("weather forecast", snakeDifficulty("C1"))).toBe(false);
    expect(plays("get along", b1)).toBe(true);
  });
});
