import { describe, expect, it, vi } from "vitest";
import type { QuickTranslationEntry } from "../../ports/quick-translation.repository.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { WordToShare } from "../../ports/shared-word.repository.js";
import { isReaction } from "./service.js";
import { type TranslateSharedWordDeps, translateSharedWord } from "./translate.js";

const word = (meaning: string): WordToShare => ({
  original: "zámek",
  sourceLang: "cs",
  inputType: "word",
  emoji: null,
  translations: [{ lang: "ru", text: meaning }],
});

function setup() {
  const store = new Map<string, QuickTranslationEntry>();
  const asked: { prompt: string }[] = [];
  const deps: TranslateSharedWordDeps = {
    quickTranslationRepository: {
      find: async (text, source, langs, key) =>
        langs.flatMap((lang) => store.get([text, source, lang, key].join()) ?? []),
      save: async (text, source, entries, key) => {
        for (const entry of entries) store.set([text, source, entry.lang, key].join(), entry);
      },
    },
    settings: { getQuickLookupConfig: async () => ({ modelId: "small", dailyByPlan: {} }) } as unknown as SettingsPort,
    ai: {
      generateObject: vi.fn(async (prompt: string, schema: { parse(value: unknown): unknown }) => {
        asked.push({ prompt });
        const quickTranslations = ["de", "pl"].map((lang) => ({ lang, text: `${lang}-word`, synonyms: [] }));
        return schema.parse({ known: true, quickTranslations, sourceSynonyms: [] });
      }) as never,
    },
  };
  return { deps, asked };
}

describe("translating a shared word", () => {
  it("asks for a language once and gives everyone the stored answer", async () => {
    const { deps, asked } = setup();
    expect(await translateSharedWord(deps, word("замок"), ["de"], 1)).toEqual([{ lang: "de", text: "de-word" }]);
    expect(await translateSharedWord(deps, word("замок"), ["de", "pl"], 2)).toHaveLength(2);
    await translateSharedWord(deps, word("замок"), ["de", "pl"], 3);
    expect(asked).toHaveLength(2);
    expect(asked[1]?.prompt).not.toContain('"de" (');
  });

  it("keeps the two meanings of one word apart", async () => {
    const { deps, asked } = setup();
    await translateSharedWord(deps, word("замок (здание)"), ["de"], 1);
    await translateSharedWord(deps, word("замок (на двери)"), ["de"], 1);
    expect(asked).toHaveLength(2);
    expect(asked[1]?.prompt).toContain("замок (на двери)");
  });

  it("asks nothing when every language is there", async () => {
    const { deps, asked } = setup();
    expect(await translateSharedWord(deps, word("замок"), [], 1)).toEqual([]);
    expect(asked).toHaveLength(0);
  });
});

describe("a reaction", () => {
  it.each(["👍", "❤️", "👨‍👩‍👧", "🇨🇿", "👍🏽", "1️⃣", "#️⃣", "🏴󠁧󠁢󠁥󠁮󠁧󠁿"])("may be %s", (emoji) =>
    expect(isReaction(emoji)).toBe(true));
  it.each(["", "👍👍", "ok", "1", "👍 "])("may not be %j", (text) => expect(isReaction(text)).toBe(false));
});
