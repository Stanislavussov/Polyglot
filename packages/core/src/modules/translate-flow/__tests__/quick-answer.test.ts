/**
 * Spec — the quick answer: the plain translation with its synonyms, made by one small
 * AI call beside the full pipeline, so a learner in class reads the answer in a second
 * while the rest of the card is still being made.
 *
 * 1. Its language is the card's answer: the native language for a word in a studied
 *    language, the first studied language for a word in the native one.
 * 2. A word the model does not know as written gets no quick answer: the full pipeline
 *    asks about it instead, and a confident guess must not flash first. A failed call
 *    is no quick answer either — the full card still comes.
 * 3. It fills the answer's block only while the pipeline has none of its own; the
 *    pipeline's translation always wins. A sentence gets no synonyms.
 */
import { describe, expect, it, vi } from "vitest";
import type { TranslateOutput } from "../../translation/types.js";
import { quickAnswerLang, requestQuickAnswer, withQuickAnswer } from "../quick-answer.js";

describe("quickAnswerLang", () => {
  it("answers a studied-language word in the native language", () => {
    expect(
      quickAnswerLang({ sourceLang: "cs", nativeLang: "ru", learningLangs: ["cs", "de"], targetLangs: ["ru", "de"] }),
    ).toBe("ru");
  });

  it("answers a native-language word in the first studied language", () => {
    expect(
      quickAnswerLang({ sourceLang: "ru", nativeLang: "ru", learningLangs: ["de", "cs"], targetLangs: ["cs", "de"] }),
    ).toBe("de");
  });

  it("has no answer when no target is one of the learner's languages", () => {
    expect(
      quickAnswerLang({ sourceLang: "ru", nativeLang: "ru", learningLangs: ["de"], targetLangs: [] }),
    ).toBeUndefined();
  });
});

describe("requestQuickAnswer", () => {
  const input = { text: "auto", sourceLang: "cs", lang: "ru", sentence: false, model: "model-a", userId: 7 };

  it("asks one small call and returns the translation with its synonyms", async () => {
    const generateObject = vi
      .fn()
      .mockResolvedValue({ known: true, quickTranslation: " машина ", quickSynonyms: ["автомобиль", " ", "тачка"] });
    const quick = await requestQuickAnswer({ generateObject }, input);
    expect(quick).toEqual({ lang: "ru", text: "машина", synonyms: ["автомобиль", "тачка"] });
    expect(generateObject).toHaveBeenCalledOnce();
    const [prompt, , model] = generateObject.mock.calls[0] ?? [];
    expect(prompt).toContain("auto");
    expect(prompt).toContain("Czech");
    expect(prompt).toContain("Russian");
    expect(model).toBe("model-a");
  });

  it("gives nothing for a word the model does not know as written", async () => {
    const generateObject = vi.fn().mockResolvedValue({ known: false, quickTranslation: "машина", quickSynonyms: [] });
    expect(await requestQuickAnswer({ generateObject }, input)).toBeNull();
  });

  it("gives nothing when the call fails or answers empty", async () => {
    expect(
      await requestQuickAnswer({ generateObject: vi.fn().mockRejectedValue(new Error("down")) }, input),
    ).toBeNull();
    const empty = vi.fn().mockResolvedValue({ known: true, quickTranslation: "  ", quickSynonyms: ["x"] });
    expect(await requestQuickAnswer({ generateObject: empty }, input)).toBeNull();
  });

  it("drops synonyms for a sentence", async () => {
    const generateObject = vi
      .fn()
      .mockResolvedValue({ known: true, quickTranslation: "Где вокзал?", quickSynonyms: ["x"] });
    expect(await requestQuickAnswer({ generateObject }, { ...input, text: "Kde je nádraží?", sentence: true })).toEqual(
      {
        lang: "ru",
        text: "Где вокзал?",
        synonyms: [],
      },
    );
  });
});

describe("withQuickAnswer", () => {
  const quick = { lang: "ru", text: "машина", synonyms: ["автомобиль"] };
  const base = (translations: TranslateOutput["translations"]): TranslateOutput => ({
    original: "auto",
    sourceLang: "cs",
    nativeSynonyms: [],
    translations,
  });

  it("fills the answer's block while the pipeline has none", () => {
    const merged = withQuickAnswer(base({}), quick);
    expect(merged.translations.ru).toEqual({ text: "машина", synonyms: [{ text: "автомобиль" }], examples: [] });
  });

  it("keeps the pipeline's own translation", () => {
    const own = { text: "автомобиль", synonyms: [], examples: [] };
    expect(withQuickAnswer(base({ ru: own }), quick).translations.ru).toBe(own);
  });

  it("leaves the other languages as the pipeline sent them", () => {
    const other = { text: "Auto", synonyms: [], examples: [] };
    expect(withQuickAnswer(base({ de: other }), quick).translations.de).toBe(other);
  });
});
