/**
 * Spec — the quick answer: the word in every one of the learner's languages, each with its
 * synonyms, made by one small AI call beside the full pipeline, so a learner in class reads
 * every translation in a second while the rest of the card is still being made.
 *
 * 1. One call covers every language the card translates into; a language the model leaves
 *    out, answers empty or was not asked for is simply missing.
 * 2. A word the model does not know as written gets no quick answer: the full pipeline asks
 *    about it instead, and a confident guess must not flash first. A failed call is no quick
 *    answer either — the full card still comes.
 * 3. It fills a language's block only while the pipeline has none of its own; the pipeline's
 *    translation always wins. A sentence gets no synonyms.
 * 4. The same call names synonyms of the word itself, in its own language, so they stand under
 *    the word from the first second; the pipeline's own source block replaces them when it comes.
 */
import { describe, expect, it, vi } from "vitest";
import type { TranslateOutput } from "../../translation/types.js";
import { requestQuickAnswer, withQuickAnswer } from "../quick-answer.js";

describe("requestQuickAnswer", () => {
  const input = { text: "auto", sourceLang: "cs", langs: ["ru", "de"], sentence: false, model: "model-a", userId: 7 };
  const reply = (
    quickTranslations: { lang: string; text: string; synonyms: string[] }[],
    known = true,
    sourceSynonyms: string[] = [],
  ) => vi.fn().mockResolvedValue({ known, quickTranslations, sourceSynonyms });

  it("asks one small call for every language and returns each translation with its synonyms", async () => {
    const generateObject = reply([
      { lang: "ru", text: " машина ", synonyms: ["автомобиль", " ", "машина", "тачка"] },
      { lang: "de", text: "Auto", synonyms: ["Wagen"] },
    ]);
    const quick = await requestQuickAnswer({ generateObject }, input);
    expect(quick?.translations).toEqual([
      { lang: "ru", text: "машина", synonyms: ["автомобиль", "тачка"] },
      { lang: "de", text: "Auto", synonyms: ["Wagen"] },
    ]);
    expect(generateObject).toHaveBeenCalledOnce();
    const [prompt, , model] = generateObject.mock.calls[0] ?? [];
    expect(prompt).toContain("auto");
    expect(prompt).toContain("Czech");
    expect(prompt).toContain('"ru" (Russian)');
    expect(prompt).toContain('"de" (German)');
    expect(model).toBe("model-a");
  });

  it("keeps only the languages it asked for, once each, and drops empty ones", async () => {
    const generateObject = reply([
      { lang: "ru", text: "машина", synonyms: [] },
      { lang: "ru", text: "авто", synonyms: [] },
      { lang: "fr", text: "voiture", synonyms: [] },
      { lang: "de", text: " ", synonyms: [] },
    ]);
    expect((await requestQuickAnswer({ generateObject }, input))?.translations).toEqual([
      { lang: "ru", text: "машина", synonyms: [] },
    ]);
  });

  it("names synonyms of the word itself, without the word and without repeats", async () => {
    const generateObject = reply([{ lang: "ru", text: "машина", synonyms: [] }], true, [
      " vůz ",
      "auto",
      "",
      "vůz",
      "automobil",
    ]);
    const quick = await requestQuickAnswer({ generateObject }, input);
    expect(quick?.sourceSynonyms).toEqual(["vůz", "automobil"]);
    expect(generateObject.mock.calls[0]?.[0]).toContain('"sourceSynonyms"');
  });

  it("gives nothing for a word the model does not know as written", async () => {
    const generateObject = reply([{ lang: "ru", text: "машина", synonyms: [] }], false);
    expect(await requestQuickAnswer({ generateObject }, input)).toBeNull();
  });

  it("gives nothing when the call fails or answers no language", async () => {
    expect(
      await requestQuickAnswer({ generateObject: vi.fn().mockRejectedValue(new Error("down")) }, input),
    ).toBeNull();
    expect(await requestQuickAnswer({ generateObject: reply([]) }, input)).toBeNull();
  });

  it("drops synonyms for a sentence", async () => {
    const generateObject = reply([{ lang: "ru", text: "Где вокзал?", synonyms: ["x"] }], true, ["y"]);
    expect(await requestQuickAnswer({ generateObject }, { ...input, text: "Kde je nádraží?", sentence: true })).toEqual(
      {
        translations: [{ lang: "ru", text: "Где вокзал?", synonyms: [] }],
        sourceSynonyms: [],
      },
    );
  });
});

describe("withQuickAnswer", () => {
  const quick = {
    translations: [
      { lang: "ru", text: "машина", synonyms: ["автомобиль"] },
      { lang: "de", text: "Auto", synonyms: [] },
    ],
    sourceSynonyms: ["vůz"],
  };
  const base = (translations: TranslateOutput["translations"]): TranslateOutput => ({
    original: "auto",
    sourceLang: "cs",
    nativeSynonyms: [],
    translations,
  });

  it("fills every language the pipeline has not sent yet", () => {
    const merged = withQuickAnswer(base({}), quick);
    expect(merged.translations).toEqual({
      ru: { text: "машина", synonyms: [{ text: "автомобиль" }], examples: [] },
      de: { text: "Auto", synonyms: [], examples: [] },
    });
  });

  it("keeps the pipeline's own translation where it has one", () => {
    const own = { text: "Wagen", synonyms: [], examples: [] };
    const merged = withQuickAnswer(base({ de: own }), quick);
    expect(merged.translations.de).toBe(own);
    expect(merged.translations.ru?.text).toBe("машина");
  });

  it("puts the word's own synonyms under it until the pipeline sends its source block", () => {
    expect(withQuickAnswer(base({}), quick).sourceUsage).toEqual({
      explanation: "",
      synonyms: [{ text: "vůz" }],
      examples: [],
    });
    const own = { explanation: "a car", synonyms: [{ text: "automobil" }], examples: [] };
    expect(withQuickAnswer({ ...base({}), sourceUsage: own }, quick).sourceUsage).toBe(own);
    expect(withQuickAnswer(base({}), { ...quick, sourceSynonyms: [] }).sourceUsage).toBeUndefined();
  });
});
