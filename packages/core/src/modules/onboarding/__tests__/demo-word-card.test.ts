/**
 * The onboarding's demo word as a full card:
 * - the learner's language answers first and explains the word; the other languages they study follow;
 * - nothing is deferred: opening any part of it asks the AI for nothing;
 * - other meanings are offered only when there are at least two;
 * - no card at all rather than one with a hole in it.
 */
import { describe, expect, it } from "vitest";
import type { DemoWordText, OnboardingDemoWord } from "../../../ports/onboarding-demo-word.repository.js";
import { demoWordCard } from "../demo-word-card.js";

const inLang = (lang: string): DemoWordText => ({
  text: `${lang} text`,
  synonyms: [`${lang} synonym`],
  meaning: `${lang} meaning`,
  explanation: `${lang} explanation`,
  examples: [`${lang} first`, `${lang} second`],
});

const word: OnboardingDemoWord = {
  sourceLang: "en",
  headword: "awkward",
  emoji: "😬",
  inputType: "word",
  content: {
    examples: ["en first", "en second"],
    synonyms: ["embarrassing"],
    senses: [],
    langs: { ru: inLang("ru"), de: inLang("de"), cs: inLang("cs") },
  },
};

describe("demoWordCard", () => {
  it("answers in the learner's language first, then in the others they study, with nothing left to fetch", () => {
    const card = demoWordCard(word, "ru", ["en", "de"]);
    expect(card).toMatchObject({
      original: "awkward",
      sourceLang: "en",
      nativeMeaning: "ru meaning",
      sourceUsage: {
        explanation: "ru explanation",
        synonyms: [{ text: "embarrassing" }],
        examples: [
          { target: "en first", native: "ru first" },
          { target: "en second", native: "ru second" },
        ],
      },
    });
    expect(Object.keys(card?.translations ?? {})).toEqual(["ru", "de"]);
    expect(card?.translations.de).toMatchObject({
      text: "de text",
      examples: [
        { target: "de first", native: "ru first" },
        { target: "de second", native: "ru second" },
      ],
    });
    expect(card?.deferredDetails).toBeUndefined();
    expect(card?.senses).toBeUndefined();
  });

  it("explains each meaning in the learner's language and translates it into the studied ones", () => {
    const sense = (anchor: string) => ({
      anchor,
      labels: { ru: `${anchor} explained`, de: "unused" },
      words: { ru: "unused", de: `${anchor} in German` },
    });
    const senses = [sense("embarrassing"), sense("clumsy")];
    const card = demoWordCard({ ...word, content: { ...word.content, senses } }, "ru", ["en", "de"]);
    expect(card?.senses).toEqual({
      langs: ["ru", "de"],
      items: [
        { anchor: "embarrassing", labels: { ru: "embarrassing explained", de: "embarrassing in German" } },
        { anchor: "clumsy", labels: { ru: "clumsy explained", de: "clumsy in German" } },
      ],
    });
  });

  it("gives no card when a language of the learner has no prepared text", () => {
    expect(demoWordCard(word, "kk", ["en"])).toBeNull();
    expect(demoWordCard(word, "ru", ["en", "kk"])).toBeNull();
  });
});
