/** One short translation, shared by every learner who meets the same word. Holds no learner id. */
export interface QuickTranslationEntry {
  lang: string;
  text: string;
  synonyms: string[];
}

export interface QuickTranslationRepository {
  /** The stored answers for this exact text, for whichever of `targetLangs` have one. */
  find(text: string, sourceLang: string, targetLangs: readonly string[]): Promise<QuickTranslationEntry[]>;
  /** Keeps the first answer when two learners ask at the same moment; never throws on a duplicate. */
  save(text: string, sourceLang: string, entries: readonly QuickTranslationEntry[]): Promise<void>;
}
