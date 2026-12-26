/**
 * Spec — an expression of the day and a picked word are cards the learner did not translate, yet they get the same
 * mentor and etymology as a translated one: each is rebuilt into the card the mentor reads.
 *
 * 1. The word, its language, its meaning or note, its example and its translation all reach the mentor.
 * 2. An expression is a phrase; a picked word is a word, or a phrase when it has a space.
 * 3. The etymology is offered for the learned language, never for the learner's own.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../vue/i18n", () => ({ t: (key: string) => key }));
vi.mock("../vue/settings", () => ({ isOwnLanguage: () => true }));

const { expressionCard, phraseCard, pickItemCard } = await import("./explore-cards");

const expression = {
  expression: "costar un ojo de la cara",
  translation: "to cost an arm and a leg",
  meaning: "Very expensive.",
  sourceKind: "folk",
  example: "Este coche cuesta un ojo de la cara.",
  lang: "es",
};

const item = {
  id: 1,
  word: "perro",
  nativeTranslation: "dog",
  emoji: "🐕",
  type: null,
  level: null,
  exampleTarget: "El perro ladra.",
  exampleNative: "The dog barks.",
  note: "Masculine.",
  saved: false,
  entryId: null,
};

describe("expressionCard", () => {
  it("carries the expression, its meaning, example and translation", () => {
    const card = expressionCard(expression, "en");
    expect(card).toMatchObject({
      original: "costar un ojo de la cara",
      sourceLang: "es",
      inputType: "phrase",
      targetLangs: ["en"],
      etymologyEligible: true,
      sourceUsage: { explanation: "Very expensive.", examples: [{ target: "Este coche cuesta un ojo de la cara." }] },
      translations: [{ lang: "en", text: "to cost an arm and a leg" }],
    });
  });

  it("has no translation when the server sent none", () => {
    expect(expressionCard({ ...expression, translation: null }, "en").translations).toEqual([]);
  });
});

describe("pickItemCard", () => {
  it("carries the word, its note, example and translation", () => {
    expect(pickItemCard(item, "es", "en")).toMatchObject({
      original: "perro",
      sourceLang: "es",
      emoji: "🐕",
      inputType: "word",
      etymologyEligible: true,
      sourceUsage: { explanation: "Masculine." },
      translations: [{ lang: "en", text: "dog", examples: [{ target: "El perro ladra.", native: "The dog barks." }] }],
    });
  });

  it("is a phrase when it has a space", () => {
    expect(pickItemCard({ ...item, word: "de nada" }, "es", "en").inputType).toBe("phrase");
  });

  it("offers etymology in the learner's own language too", () => {
    expect(pickItemCard(item, "en", "en").etymologyEligible).toBe(true);
  });
});

describe("phraseCard", () => {
  const phrase = {
    id: 1,
    phrase: "aufstehen",
    nativeTranslation: "to get up",
    emoji: "⏰",
    type: "word",
    level: "A1",
    context: "Ich muss früh aufstehen.",
    saved: false,
  };

  it("carries the phrase, its translation and the sentence it was found in", () => {
    expect(phraseCard(phrase, "de", "en")).toMatchObject({
      original: "aufstehen",
      sourceLang: "de",
      emoji: "⏰",
      inputType: "word",
      etymologyEligible: true,
      translations: [
        { lang: "en", text: "to get up", examples: [{ target: "Ich muss früh aufstehen.", native: null }] },
      ],
    });
  });

  it("is a phrase for every other type, as when it is saved", () => {
    expect(phraseCard({ ...phrase, type: "idiom" }, "de", "en").inputType).toBe("phrase");
  });

  it("has no translation when none was found", () => {
    expect(phraseCard({ ...phrase, nativeTranslation: null }, "de", "en").translations).toEqual([]);
  });
});
