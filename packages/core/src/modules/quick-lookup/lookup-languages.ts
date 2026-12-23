import { isSupportedLanguage } from "../i18n/language-registry.js";
import { findLettersOutsideAlphabet } from "../language-detect/alphabets.js";
import { detectLanguageWithConfidence } from "../language-detect/detect-language.js";

/** What a reader wants to see: their own language, or, for a word of their own, the ones they learn. */
export function quickLookupTargets(sourceLang: string, nativeLang: string, learningLangs: readonly string[]): string[] {
  return sourceLang === nativeLang ? learningLangs.filter((code) => code !== nativeLang) : [nativeLang];
}

/**
 * The likely language of a selected word, without an AI call. The page's own `lang` is the best
 * hint there is, unless the word has letters that language does not write (an English page
 * template around Czech text). It stays a guess: the model names the real language in its answer.
 */
export function guessLookupLanguage(
  text: string,
  pageLang: string | undefined,
  nativeLang: string,
  learningLangs: readonly string[],
): string | undefined {
  const page = pageLang?.trim().toLowerCase().split(/[-_]/)[0];
  if (page && isSupportedLanguage(page) && couldBeWrittenIn(text, page)) return page;
  return detectLanguageWithConfidence(text, [...new Set([nativeLang, ...learningLangs, "en"])]).language;
}

export function couldBeWrittenIn(text: string, lang: string): boolean {
  return findLettersOutsideAlphabet(text, lang).length === 0;
}

/** The learner's languages this word can be in, the ones they learn first: that is what they look up. */
export function possibleLookupLanguages(text: string, nativeLang: string, learningLangs: readonly string[]): string[] {
  return [...new Set([...learningLangs, nativeLang])].filter((lang) => couldBeWrittenIn(text, lang));
}
