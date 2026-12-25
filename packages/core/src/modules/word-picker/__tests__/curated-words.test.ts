/**
 * Topics whose words are written ahead: the list decides the words, their examples and the facts; the model translates.
 */
import { describe, expect, it, vi } from "vitest";
import type { GenerateObjectFn } from "../../../ports/ai.port.js";
import { nextCuratedWords } from "../curated-words.js";
import { localizeCuratedWords } from "../localize-curated.service.js";

const LANGUAGES = { learningLanguage: "English", nativeLanguage: "Russian" };
const translated = (word: string) => ({
  word,
  nativeTranslation: `${word}-ru`,
  exampleNative: "пример",
  note: "история",
});
const answering = (items: unknown[]) => vi.fn().mockResolvedValue({ items }) as unknown as GenerateObjectFn;

describe("nextCuratedWords", () => {
  it("leaves the choice to the model for a topic or language with no list", () => {
    expect(nextCuratedWords("false-friends", "en", [], 8)).toBeNull();
    expect(nextCuratedWords("dark-past", "de", [], 8)).toBeNull();
  });

  it("skips words already seen, whatever their case, and ends when the list does", () => {
    const first = nextCuratedWords("dark-past", "en", [], 8)!;
    expect(first).toHaveLength(8);
    const seen = first.map((entry) => entry.word.toUpperCase());
    const second = nextCuratedWords("dark-past", "en", seen, 8)!;
    expect(second.filter((entry) => first.includes(entry))).toEqual([]);

    const all = nextCuratedWords("dark-past", "en", [], 1000)!.map((entry) => entry.word);
    expect(new Set(all).size).toBe(all.length);
    expect(nextCuratedWords("dark-past", "en", all, 8)).toEqual([]);
  });
});

describe("localizeCuratedWords", () => {
  const words = nextCuratedWords("dark-past", "en", [], 2)!;

  it("takes only the translations from the model", async () => {
    const reply = words.map((entry) => ({ ...translated(entry.word), emoji: "❌", exampleTarget: "Invented." }));
    const items = await localizeCuratedWords(words, LANGUAGES, { generateObjectFn: answering(reply), modelId: "m" });
    expect(items[0]).toEqual({
      word: words[0]!.word,
      emoji: words[0]!.emoji,
      type: words[0]!.type,
      level: words[0]!.level,
      exampleTarget: words[0]!.example,
      nativeTranslation: `${words[0]!.word}-ru`,
      exampleNative: "пример",
      note: "история",
    });
  });

  it("drops a word that is not on the list", async () => {
    const reply = [translated("salary"), translated(words[1]!.word)];
    const items = await localizeCuratedWords(words, LANGUAGES, { generateObjectFn: answering(reply), modelId: "m" });
    expect(items.map((item) => item.word)).toEqual([words[1]!.word]);
  });

  it("fails rather than claim the topic has run out when the model answers with none of the words", async () => {
    const deps = { generateObjectFn: answering([translated("salary")]), modelId: "m" };
    await expect(localizeCuratedWords(words, LANGUAGES, deps)).rejects.toThrow();
  });
});
