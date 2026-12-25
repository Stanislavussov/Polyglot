import { z } from "zod";
import type { CuratedWord } from "./curated-words.js";
import { normalizeWord } from "./normalize.js";
import type { PickWordsDeps } from "./pick.service.js";
import type { PickedItem } from "./types.js";

const localizedSchema = z.object({
  items: z.array(
    z.object({
      word: z.string().describe("The word exactly as given"),
      nativeTranslation: z.string().describe("Short translation of the given meaning"),
      exampleNative: z.string().describe("Natural translation of the example"),
      note: z.string().describe("The fact, retold in the learner's language"),
    }),
  ),
});

function buildPrompt(words: readonly CuratedWord[], learningLanguage: string, nativeLanguage: string): string {
  const list = words.map(({ word, meaning, example, fact }) => ({ word, meaning, example, fact }));
  return `Translate these ${learningLanguage} vocabulary cards into ${nativeLanguage} for a learner.

For each card, in the same order:
- word: copy it unchanged.
- nativeTranslation: the usual ${nativeLanguage} word or short phrase for the given meaning.
- exampleNative: the example in natural ${nativeLanguage}.
- note: the fact in natural, lively ${nativeLanguage}. Add nothing and drop no doubt: "probably" stays "probably". Where the fact explains a foreign or old word, keep that word readable.

${JSON.stringify(list, null, 1)}`;
}

/** Everything but the translations comes from the list itself, so nothing the model changes there can reach the card. */
export async function localizeCuratedWords(
  words: readonly CuratedWord[],
  languages: { learningLanguage: string; nativeLanguage: string },
  deps: PickWordsDeps,
): Promise<PickedItem[]> {
  const result = await deps.generateObjectFn<z.infer<typeof localizedSchema>>(
    buildPrompt(words, languages.learningLanguage, languages.nativeLanguage),
    localizedSchema,
    deps.modelId,
    { maxTokens: 4096 },
  );
  const byWord = new Map(result.items.map((item) => [normalizeWord(item.word), item]));
  const items = words.flatMap((entry): PickedItem[] => {
    const localized = byWord.get(normalizeWord(entry.word));
    if (!localized) return [];
    return [
      {
        word: entry.word,
        nativeTranslation: localized.nativeTranslation,
        emoji: entry.emoji,
        type: entry.type,
        level: entry.level,
        exampleTarget: entry.example,
        exampleNative: localized.exampleNative,
        note: localized.note,
      },
    ];
  });
  // An empty set reads as "no new words left", which is not what happened.
  if (items.length === 0) throw new Error("The model returned none of the curated words");
  return items;
}
