import type { Expression, ExtractedPhrase, PickItem } from "./learn-types";
import type { TranslateExample, TranslateResult, TranslateTarget } from "./types";
import { etymologyEligible } from "./use-word-explore";

// Cards the learner did not translate themselves, rebuilt into the shape the mentor reads, so they offer the same
// actions as a translated one.

function target(lang: string, text: string, examples: TranslateExample[] = []): TranslateTarget {
  return {
    lang,
    text,
    expressionType: null,
    equivalentNote: null,
    usageNote: null,
    connotationWarning: null,
    alternatives: [],
    synonyms: [],
    examples,
  };
}

function card(
  fields: Pick<TranslateResult, "original" | "sourceLang" | "emoji" | "sourceUsage" | "translations" | "inputType">,
): TranslateResult {
  const inputType = fields.inputType ?? "word";
  return {
    ...fields,
    targetLangs: fields.translations.map((translation) => translation.lang),
    sentence: false,
    nativeMeaning: null,
    unverified: false,
    correction: null,
    savedEntryId: null,
    etymologyEligible: etymologyEligible(inputType),
  };
}

export function expressionCard(expression: Expression, nativeLang: string | null): TranslateResult {
  return card({
    original: expression.expression,
    sourceLang: expression.lang,
    emoji: null,
    inputType: "phrase",
    sourceUsage: {
      headword: null,
      explanation: expression.meaning,
      synonyms: [],
      examples: [{ context: "", target: expression.example, native: null }],
    },
    translations: expression.translation && nativeLang ? [target(nativeLang, expression.translation)] : [],
  });
}

export function pickItemCard(item: PickItem, lang: string, nativeLang: string): TranslateResult {
  const examples = item.exampleTarget ? [{ context: "", target: item.exampleTarget, native: item.exampleNative }] : [];
  return card({
    original: item.word,
    sourceLang: lang,
    emoji: item.emoji,
    inputType: /\s/.test(item.word.trim()) ? "phrase" : "word",
    sourceUsage: item.note ? { headword: null, explanation: item.note, synonyms: [], examples: [] } : null,
    translations: [target(nativeLang, item.nativeTranslation, examples)],
  });
}

/** A phrase from a video or an article; the sentence it was found in is its example. */
export function phraseCard(phrase: ExtractedPhrase, lang: string, nativeLang: string): TranslateResult {
  const examples = phrase.context ? [{ context: "", target: phrase.context, native: null }] : [];
  return card({
    original: phrase.phrase,
    sourceLang: lang,
    emoji: phrase.emoji,
    inputType: phrase.type === "word" ? "word" : "phrase",
    sourceUsage: null,
    translations: phrase.nativeTranslation ? [target(nativeLang, phrase.nativeTranslation, examples)] : [],
  });
}
