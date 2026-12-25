/**
 * Spec — the folded parts of a card, asked for one at a time.
 *
 * 1. A part is one request about that part alone; its answer never changes the translation already shown, and the
 *    part leaves `deferredDetails`.
 * 2. The source note keeps the shown headword and synonyms, and drops a hint that gives the answer away.
 * 3. What the template turns off is not asked for.
 * 4. Bad examples are asked for once more, never twice.
 * 5. A word already in the dictionary with this translation answers without the AI; another meaning of it does not.
 * 6. Saving fills only what the entry lacks, and one failed part does not stop the others or throw.
 */
import { describe, expect, it, vi } from "vitest";
import type { TranslateOutput } from "../../translation/types.js";
import {
  type CardForDetails,
  type CompleteSavedCardDeps,
  completeSavedCard,
  loadCardDetails,
} from "../card-details.js";

const example = (target: string) => ({ context: "c", target, native: "перевод" });
const LANG = {
  text: "something else",
  examples: [example("Mám nový dům."), example("Ten dům je velký."), example("Dům stojí u lesa.")],
  usageNote: "обычное слово",
  alternatives: null,
  connotationWarning: null,
};
const SOURCE = {
  sourceUsage: {
    headword: "changed",
    explanation: "жилое здание",
    synonyms: [{ text: "changed" }],
    examples: [example("The house is big.")],
    recallHint: "дом, где живут",
  },
};

const card = (): TranslateOutput => ({
  original: "house",
  sourceLang: "en",
  nativeMeaning: "здание для жилья",
  sourceUsage: { headword: "house", explanation: "", synonyms: [{ text: "home" }], examples: [] },
  nativeSynonyms: [],
  translations: {
    ru: { text: "дом", synonyms: [], examples: [] },
    cs: { text: "dům", synonyms: [{ text: "barák" }], examples: [] },
  },
  deferredDetails: ["source", "cs"],
});

function setup(fields: Record<string, boolean> | null = null) {
  const generateObject = vi.fn(async (prompt: string) => (prompt.includes("already settled") ? LANG : SOURCE));
  const deps = {
    settings: { getDefaultAIModelForPlan: async () => "model-a", getFallbackAIModel: async () => null },
    users: { getSettings: async () => ({ nativeLang: "ru", learningLangs: ["en", "cs"] }) },
    templates: { getByUserId: async () => (fields ? { name: "Mine", fields } : null) },
    ai: { generateObject },
    languageCache: { getLang: (code: string) => ({ id: { en: 1, ru: 2, cs: 3 }[code], code }) },
    vocabulary: { findById: vi.fn(), updateEntry: vi.fn(), updateTranslation: vi.fn() },
    logEvent: vi.fn(),
  };
  return { generateObject, deps, use: deps as unknown as CompleteSavedCardDeps };
}

const user: CardForDetails["user"] = { id: 1, subscriptionPlan: "free" } as CardForDetails["user"];
const shown = (output = card()) => ({ user, output, inputType: "word" as const });

describe("loadCardDetails", () => {
  it("adds one language's details and leaves the shown translation alone", async () => {
    const { generateObject, use } = setup();
    const loaded = await loadCardDetails(use, shown(), "cs");
    expect(generateObject).toHaveBeenCalledOnce();
    expect(loaded.translations.cs).toMatchObject({
      text: "dům",
      synonyms: [{ text: "barák" }],
      usageNote: "обычное слово",
      examples: LANG.examples,
    });
    expect(loaded.translations.ru).toEqual(card().translations.ru);
    expect(loaded.deferredDetails).toEqual(["source"]);
  });

  it("adds the note about the word, keeping its headword and dropping a hint that names the answer", async () => {
    const { use } = setup();
    const loaded = await loadCardDetails(use, shown(), "source");
    expect(loaded.sourceUsage).toEqual({
      headword: "house",
      synonyms: [{ text: "home" }],
      explanation: "жилое здание",
      examples: SOURCE.sourceUsage.examples,
      recallHint: null,
    });
    expect(loaded.deferredDetails).toEqual(["cs"]);
  });

  it("does not ask for what the template turns off", async () => {
    const off = {
      synonyms: true,
      examples: false,
      alternatives: false,
      equivalentNote: true,
      connotationWarning: true,
    };
    const { generateObject, use } = setup(off);
    generateObject.mockResolvedValue({ ...LANG, examples: undefined } as never);
    const loaded = await loadCardDetails(use, shown(), "cs");
    expect(generateObject).toHaveBeenCalledOnce();
    expect(generateObject.mock.calls[0]?.[0]).not.toContain("exactly 3 short examples");
    expect(loaded.translations.cs?.examples).toEqual([]);
  });

  it("asks once more for examples that are not sentences, and no more", async () => {
    const { generateObject, use } = setup();
    const bare = { sourceUsage: { ...SOURCE.sourceUsage, examples: [example("house")] } };
    generateObject.mockResolvedValue(bare as never);
    await loadCardDetails(use, shown(), "source");
    expect(generateObject).toHaveBeenCalledTimes(2);
  });

  it("reads a saved word's details instead of paying for them, unless it was saved in another meaning", async () => {
    const { generateObject, use } = setup();
    const saved = card();
    saved.translations.cs = { ...LANG, text: "dům", synonyms: [], usageNote: "из словаря" };
    expect((await loadCardDetails(use, shown(), "cs", saved)).translations.cs?.usageNote).toBe("из словаря");
    expect(generateObject).not.toHaveBeenCalled();
    saved.translations.cs.text = "sněmovna";
    expect((await loadCardDetails(use, shown(), "cs", saved)).translations.cs?.usageNote).toBe("обычное слово");
  });
});

describe("completeSavedCard", () => {
  const entry = (cs: object = {}) => ({
    sourceLangId: 1,
    sourceUsage: { explanation: "", synonyms: [], examples: [] },
    translations: [{ targetLangId: 3, text: "dům", usageNote: null, details: { synonyms: [], examples: [] }, ...cs }],
  });

  it("fills every missing part", async () => {
    const { deps, use } = setup();
    deps.vocabulary.findById.mockResolvedValue(entry());
    await completeSavedCard(use, shown(), 7);
    expect(deps.vocabulary.updateEntry).toHaveBeenCalledWith(7, {
      sourceUsage: expect.objectContaining({ explanation: "жилое здание" }),
    });
    expect(deps.vocabulary.updateTranslation).toHaveBeenCalledWith(
      7,
      3,
      expect.objectContaining({
        usageNote: "обычное слово",
        details: expect.objectContaining({ examples: LANG.examples }),
      }),
    );
  });

  it("leaves a word saved earlier with its own details or another meaning as it was", async () => {
    const { deps, use } = setup();
    for (const cs of [{ usageNote: "своя заметка" }, { text: "sněmovna" }]) {
      deps.vocabulary.findById.mockResolvedValue(entry(cs));
      await completeSavedCard(use, shown(), 7);
    }
    expect(deps.vocabulary.updateTranslation).not.toHaveBeenCalled();
  });

  it("logs a part that failed and still writes the other", async () => {
    const { deps, generateObject, use } = setup();
    deps.vocabulary.findById.mockResolvedValue(entry());
    generateObject.mockImplementation(async (prompt: string) => {
      if (prompt.includes("already settled")) throw new Error("down");
      return SOURCE as never;
    });
    await completeSavedCard(use, shown(), 7);
    expect(deps.vocabulary.updateEntry).toHaveBeenCalledOnce();
    expect(deps.logEvent).toHaveBeenCalledWith(
      "vocabulary.details_failed",
      expect.objectContaining({ entryId: 7, part: "cs" }),
      "error",
    );
  });
});
