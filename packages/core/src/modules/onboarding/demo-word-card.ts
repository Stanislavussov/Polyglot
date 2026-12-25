import type { OnboardingDemoWord } from "../../ports/onboarding-demo-word.repository.js";
import type { Example, TranslateOutput, WordSenses } from "../translation/types.js";

const asSynonyms = (words: readonly string[]) => words.map((text) => ({ text }));

function sensesFor(word: OnboardingDemoWord, nativeLang: string, studied: readonly string[]): WordSenses | undefined {
  const { senses } = word.content;
  if (senses.length < 2) return undefined;
  const items = senses.map(({ anchor, labels, words }) => ({
    anchor,
    labels: Object.fromEntries([
      [nativeLang, labels[nativeLang] ?? ""],
      ...studied.map((lang) => [lang, words[lang] ?? ""]),
    ]),
  }));
  return { langs: [nativeLang, ...studied], items };
}

/**
 * A demo word as the translator would answer it for this learner, with nothing left to fetch: into their own language
 * first, then into the others they study. Null when a language they use has no prepared text.
 */
export function demoWordCard(
  word: OnboardingDemoWord,
  nativeLang: string,
  learningLangs: readonly string[],
): TranslateOutput | null {
  const { content, sourceLang, headword, emoji } = word;
  const native = content.langs[nativeLang];
  if (!native) return null;
  const studied = [...new Set(learningLangs)].filter((lang) => lang !== sourceLang && lang !== nativeLang);

  const translations: TranslateOutput["translations"] = {
    // As in a live card: the native examples stand under the word's own sentences, not a second time here.
    [nativeLang]: { text: native.text, synonyms: asSynonyms(native.synonyms), examples: [] },
  };
  for (const lang of studied) {
    const target = content.langs[lang];
    if (!target) return null;
    const examples: Example[] = target.examples.map((sentence, i) => ({
      context: "",
      target: sentence,
      native: native.examples[i] ?? null,
    }));
    translations[lang] = { text: target.text, synonyms: asSynonyms(target.synonyms), examples };
  }

  const senses = sensesFor(word, nativeLang, studied);
  return {
    original: headword,
    sourceLang,
    emoji,
    nativeMeaning: native.meaning,
    sourceUsage: {
      explanation: native.explanation,
      synonyms: asSynonyms(content.synonyms),
      examples: content.examples.map((target, i) => ({ context: "", target, native: native.examples[i] ?? null })),
    },
    nativeSynonyms: [],
    translations,
    ...(senses ? { senses } : {}),
  };
}
