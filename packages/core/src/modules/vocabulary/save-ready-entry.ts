import type { ServiceContainer } from "../../ports/container.js";
import type { SourceUsage } from "../../ports/vocabulary.repository.js";
import { type EnrichSavedEntryDeps, enrichSavedEntry } from "./enrich-saved-entry.js";

export type SaveReadyEntryDeps = EnrichSavedEntryDeps & Pick<ServiceContainer, "vocabularyDictionaryRepository">;

export interface ReadyEntry {
  userId: number;
  text: string;
  lang: string;
  inputType: "word" | "phrase" | "sentence";
  emoji?: string | null;
  /** The note about the word, for one whose explanation and examples were prepared in advance. */
  sourceUsage?: SourceUsage;
  /** The learner's own language first: it is also the entry's short meaning. */
  translations: readonly { lang: string; text: string }[];
  plan?: string;
}

/**
 * Saves a word that already has its translations into the default dictionary, or finds the entry the learner already
 * has for it, and upgrades a new entry to a full card in the background. Null when a language is not in the database.
 */
export async function saveReadyEntry(deps: SaveReadyEntryDeps, input: ReadyEntry): Promise<number | null> {
  const kept = await keepReadyEntry(deps, input);
  if (kept?.created) void completeReadyEntry(deps, kept.entryId, input);
  return kept?.entryId ?? null;
}

/** The first half of {@link saveReadyEntry}, for a caller that saves many words and must not ask for all cards at once. */
export async function keepReadyEntry(
  deps: SaveReadyEntryDeps,
  input: ReadyEntry,
): Promise<{ entryId: number; created: boolean } | null> {
  const { userId, text, lang, inputType } = input;
  const source = deps.languageCache.getLang(lang);
  const translations = input.translations.flatMap((translation) => {
    const target = deps.languageCache.getLang(translation.lang);
    return target ? [{ targetLangId: target.id, text: translation.text, details: { synonyms: [], examples: [] } }] : [];
  });
  const [first] = translations;
  if (!source || !first) return null;
  const existing = await deps.vocabularyRepository.findByOriginalAndSource(userId, text, source.id);
  if (existing) return { entryId: existing.id, created: false };

  const entry = await deps.vocabularyRepository.create(userId, {
    original: text,
    sourceLangId: source.id,
    inputType,
    ...(input.emoji ? { emoji: input.emoji } : {}),
    nativeMeaning: first.text,
    ...(input.sourceUsage ? { sourceUsage: input.sourceUsage } : {}),
    translations,
  });
  await deps.vocabularyDictionaryRepository.addEntryToDefault(userId, entry.id);
  return { entryId: entry.id, created: true };
}

/** The second half: the full card. */
export async function completeReadyEntry(deps: SaveReadyEntryDeps, entryId: number, input: ReadyEntry): Promise<void> {
  const { userId, text, lang, inputType, plan } = input;
  // A sentence has no fuller card: its translation is all there is.
  if (inputType === "sentence") return;
  await enrichSavedEntry(deps, {
    entryId,
    word: text,
    inputType,
    sourceLangCode: lang,
    userId,
    ...(plan ? { plan } : {}),
  });
}
