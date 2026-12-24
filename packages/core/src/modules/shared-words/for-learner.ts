import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { WordMeaning, WordToShare } from "../../ports/shared-word.repository.js";
import type { VocabularyEntryWithTranslations } from "../../ports/vocabulary.repository.js";

/** What a learner reads: their own language first, then the ones they learn. */
export interface ReaderLanguages {
  nativeLang: string;
  learningLangs: readonly string[];
}

export interface DictionaryWord {
  text: string;
  lang: string;
  translations: WordMeaning[];
}

export function readingLanguages({ nativeLang, learningLangs }: ReaderLanguages): string[] {
  return [...new Set([nativeLang, ...learningLangs])];
}

/** Languages this reader needs the word in and it does not have yet. */
export function missingLanguages(word: WordToShare, reader: ReaderLanguages): string[] {
  return readingLanguages(reader).filter(
    (lang) => lang !== word.sourceLang && !word.translations.some((meaning) => meaning.lang === lang),
  );
}

/** The word's meanings in the reader's languages only: friends may learn languages the other one never sees. */
export function meaningsFor(word: WordToShare, reader: ReaderLanguages): WordMeaning[] {
  return readingLanguages(reader).flatMap((lang) =>
    lang === word.sourceLang ? [] : (word.translations.find((meaning) => meaning.lang === lang) ?? []),
  );
}

/**
 * The word as it goes into this reader's dictionary. A word in a language they neither speak nor learn is kept as the
 * same meaning in a language they learn: it would otherwise come up in their reviews. Null when nothing to learn is left.
 */
export function dictionaryWordFor(word: WordToShare, reader: ReaderLanguages): DictionaryWord | null {
  const meanings = meaningsFor(word, reader);
  if (readingLanguages(reader).includes(word.sourceLang)) {
    return meanings.length > 0 ? { text: word.original, lang: word.sourceLang, translations: meanings } : null;
  }
  const learned = meanings.find((meaning) => meaning.lang !== reader.nativeLang);
  if (!learned) return null;
  const translations = meanings.filter((meaning) => meaning !== learned);
  return translations.length > 0 ? { text: learned.text, lang: learned.lang, translations } : null;
}

/** A saved entry as it goes to other people: its text and translations, nothing personal. */
export function wordOfEntry(
  entry: VocabularyEntryWithTranslations,
  languages: Pick<LanguageCachePort, "getAllLangs">,
): WordToShare | null {
  const codes = new Map(languages.getAllLangs().map(({ id, code }) => [id, code]));
  const sourceLang = codes.get(entry.sourceLangId);
  if (!sourceLang) return null;
  return {
    original: entry.original,
    sourceLang,
    inputType: entry.inputType,
    emoji: entry.emoji ?? null,
    translations: entry.translations.flatMap(({ targetLangId, text }) => {
      const lang = codes.get(targetLangId);
      return lang ? [{ lang, text }] : [];
    }),
  };
}
