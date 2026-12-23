import type { ServiceContainer } from "../../ports/container.js";
import { type EnrichSavedEntryDeps, enrichSavedEntry } from "../vocabulary/enrich-saved-entry.js";
import type { StarterWord } from "./starter-words.js";

export type SaveStarterWordDeps = EnrichSavedEntryDeps & Pick<ServiceContainer, "vocabularyDictionaryRepository">;

export interface SaveStarterWordInput {
  userId: number;
  word: StarterWord;
  learningLang: string;
  nativeLang: string;
  plan?: string;
}

/**
 * Saves a ready-made word into the default dictionary, or finds the entry the learner already has for it,
 * and upgrades a new entry to a full card in the background. Null when a language is not in the database.
 */
export async function saveStarterWord(deps: SaveStarterWordDeps, input: SaveStarterWordInput): Promise<number | null> {
  const { userId, word, learningLang, nativeLang, plan } = input;
  const source = deps.languageCache.getLang(learningLang);
  const native = deps.languageCache.getLang(nativeLang);
  if (!source || !native) return null;
  const existing = await deps.vocabularyRepository.findByOriginalAndSource(userId, word.text, source.id);
  if (existing) return existing.id;

  const entry = await deps.vocabularyRepository.create(userId, {
    original: word.text,
    sourceLangId: source.id,
    inputType: word.kind,
    nativeMeaning: word.translation,
    translations: [{ targetLangId: native.id, text: word.translation, details: { synonyms: [], examples: [] } }],
  });
  await deps.vocabularyDictionaryRepository.addEntryToDefault(userId, entry.id);
  void enrichSavedEntry(deps, {
    entryId: entry.id,
    word: word.text,
    inputType: word.kind,
    sourceLangCode: learningLang,
    userId,
    ...(plan ? { plan } : {}),
  });
  return entry.id;
}
