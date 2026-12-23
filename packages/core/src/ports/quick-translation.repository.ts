/** One short translation, shared by every learner who meets the same word. Holds no learner id. */
export interface QuickTranslationEntry {
  lang: string;
  text: string;
  synonyms: string[];
}

/** `contextKey`: hash of the sentence the word stood in, "" for the word alone. The two are never mixed. */
export interface QuickTranslationRepository {
  /** The stored answers for this exact text, for whichever of `targetLangs` have one. */
  find(
    text: string,
    sourceLang: string,
    targetLangs: readonly string[],
    contextKey: string,
  ): Promise<QuickTranslationEntry[]>;
  /** Keeps the first answer when two learners ask at the same moment; never throws on a duplicate. */
  save(text: string, sourceLang: string, entries: readonly QuickTranslationEntry[], contextKey: string): Promise<void>;
}
