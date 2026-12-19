import { describe, expect, it } from "vitest";
import { cardOnScreen, cardPieces, looksLikeSentence, showsTranslation } from "./card-reveal";
import type { TranslateTarget } from "./types";

const target = (text: string): TranslateTarget => ({
  lang: "cs",
  text,
  expressionType: null,
  equivalentNote: null,
  usageNote: null,
  connotationWarning: null,
  alternatives: [],
  synonyms: [],
  examples: [],
});

describe("showsTranslation", () => {
  it("waits while the card has only its header", () => {
    expect(showsTranslation({ translations: [], nativeMeaning: null })).toBe(false);
    expect(showsTranslation({ translations: [target(" ")], nativeMeaning: "" })).toBe(false);
  });

  it("is ready once the first translation or the meaning arrives", () => {
    expect(showsTranslation({ translations: [target("ahoj")], nativeMeaning: null })).toBe(true);
    expect(showsTranslation({ translations: [], nativeMeaning: "приветствие" })).toBe(true);
  });
});

describe("cardOnScreen", () => {
  const card = (translations: TranslateTarget[]) => ({ translations, nativeMeaning: null });
  const shown = card([target("pes")]);

  it("keeps the word already on screen, marked stale, while the new card has only its header", () => {
    expect(cardOnScreen(shown, null)).toEqual({ card: shown, stale: true });
    const header = card([]);
    expect(cardOnScreen(shown, header)).toEqual({ card: shown, stale: true });
  });

  it("swaps to the new card once some of its translation lands", () => {
    const fresh = card([target("kočka")]);
    expect(cardOnScreen(shown, fresh)).toEqual({ card: fresh, stale: false });
  });

  it("shows the new card as it streams when nothing was on screen", () => {
    expect(cardOnScreen(null, null)).toEqual({ card: null, stale: false });
    const header = card([]);
    expect(cardOnScreen(null, header)).toEqual({ card: header, stale: false });
  });
});

describe("cardPieces", () => {
  const card = (translations: TranslateTarget[], nativeMeaning: string | null = null) => ({
    translations,
    nativeMeaning,
    sourceUsage: null,
    correction: null,
  });

  it("counts nothing on a card with only its header", () => {
    expect(cardPieces(card([target(" ")]))).toBe(0);
  });

  it("grows with every piece that lands, so each one can tick", () => {
    const one = cardPieces(card([target("ahoj")]));
    const two = cardPieces(card([target("ahoj"), target("hallo")]));
    const withExample = cardPieces(
      card([{ ...target("ahoj"), examples: [{ context: "", target: "Ahoj!", native: "Hi!" }] }, target("hallo")]),
    );
    const withMeaning = cardPieces(card([target("ahoj"), target("hallo")], "приветствие"));
    expect(one).toBe(1);
    expect(two).toBeGreaterThan(one);
    expect(withExample).toBeGreaterThan(two);
    expect(withMeaning).toBeGreaterThan(two);
  });

  it("does not grow when the same piece is sent again", () => {
    expect(cardPieces(card([target("ahoj")]))).toBe(cardPieces(card([target("ahoj")])));
  });
});

describe("looksLikeSentence", () => {
  it("holds a word's places for a word or a short phrase", () => {
    expect(looksLikeSentence("Hund")).toBe(false);
    expect(looksLikeSentence("  Daumen drücken ")).toBe(false);
    expect(looksLikeSentence("one two three four five six")).toBe(false);
  });

  it("drops the word's places past six words, where the answer is a sentence", () => {
    expect(looksLikeSentence("one two three four five six seven")).toBe(true);
  });
});
