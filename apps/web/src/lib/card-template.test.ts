import { describe, expect, it } from "vitest";
import { missingFields, withoutHiddenFields } from "./card-template";
import type { TemplateFields, TranslateResult } from "./types";

const ALL_ON: TemplateFields = {
  synonyms: true,
  examples: true,
  alternatives: true,
  equivalentNote: true,
  connotationWarning: true,
};
const example = { context: "neutral", target: "Der Hund schläft.", native: "Собака спит." };
const card: TranslateResult = {
  original: "Hund",
  sourceLang: "de",
  targetLangs: ["ru"],
  sentence: false,
  emoji: "🐕",
  nativeMeaning: "собака",
  unverified: false,
  correction: null,
  sourceUsage: { headword: "der Hund", explanation: "Haustier", synonyms: ["Köter"], examples: [example] },
  translations: [
    {
      lang: "ru",
      text: "собака",
      expressionType: "idiomatic_equivalent",
      equivalentNote: "note",
      usageNote: "usage",
      connotationWarning: "warning",
      alternatives: ["псина"],
      synonyms: ["пёс"],
      examples: [example],
    },
  ],
  savedEntryId: null,
};

describe("withoutHiddenFields", () => {
  it("leaves the card whole when every part is on", () => {
    expect(withoutHiddenFields(card, ALL_ON)).toEqual(card);
  });

  it("hides synonyms and examples of the word and of every translation", () => {
    const shown = withoutHiddenFields(card, { ...ALL_ON, synonyms: false, examples: false });
    expect(shown.sourceUsage).toMatchObject({ explanation: "Haustier", synonyms: [], examples: [] });
    expect(shown.translations[0]).toMatchObject({ synonyms: [], examples: [], alternatives: ["псина"] });
  });

  it("hides the other parts and always keeps the translation and its usage note", () => {
    const shown = withoutHiddenFields(card, {
      ...ALL_ON,
      alternatives: false,
      equivalentNote: false,
      connotationWarning: false,
    });
    expect(shown.translations[0]).toMatchObject({
      text: "собака",
      usageNote: "usage",
      alternatives: [],
      equivalentNote: null,
      expressionType: null,
      connotationWarning: null,
    });
  });

  it("does not touch the original, so a part turned back on returns", () => {
    withoutHiddenFields(card, { ...ALL_ON, synonyms: false });
    expect(card.translations[0]?.synonyms).toEqual(["пёс"]);
  });

  it("never trims a sentence: the template is for words and phrases", () => {
    const sentence = { ...card, sentence: true };
    expect(withoutHiddenFields(sentence, { ...ALL_ON, examples: false })).toBe(sentence);
  });
});

describe("missingFields", () => {
  it("names the parts turned on after the card was made", () => {
    expect(missingFields({ ...ALL_ON, synonyms: false, examples: false }, { ...ALL_ON, examples: false })).toEqual([
      "synonyms",
    ]);
  });

  it("names nothing when parts were only turned off", () => {
    expect(missingFields(ALL_ON, { ...ALL_ON, synonyms: false })).toEqual([]);
  });
});
