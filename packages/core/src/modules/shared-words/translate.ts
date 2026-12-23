import type { AIPort } from "../../ports/ai.port.js";
import type { QuickTranslationRepository } from "../../ports/quick-translation.repository.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { WordMeaning, WordToShare } from "../../ports/shared-word.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { getLanguageName } from "../i18n/language-registry.js";
import { contextKeyOf } from "../quick-lookup/lookup-context.js";
import { requestQuickAnswer } from "../translate-flow/quick-answer.js";

export interface TranslateSharedWordDeps {
  quickTranslationRepository: QuickTranslationRepository;
  settings: SettingsPort;
  ai: Pick<AIPort, "generateObject">;
}

// The width of the shared store's text column; a longer sentence is translated without it.
const MAX_STORED_LENGTH = 80;

/**
 * The word in more languages. Each language is asked for once and kept for everyone, and nobody's plan pays for it.
 * A word can mean several things ("zámek": castle, lock), so what it already means to the sender goes along, and
 * the stored answer is kept under that meaning.
 */
export async function translateSharedWord(
  deps: TranslateSharedWordDeps,
  word: WordToShare,
  langs: readonly string[],
  userId: number,
): Promise<WordMeaning[]> {
  if (langs.length === 0) return [];
  const known = [...word.translations].sort((a, b) => a.lang.localeCompare(b.lang))[0];
  const contextHint = known && `here it means ${JSON.stringify(known.text)} in ${getLanguageName(known.lang)}`;
  const key = contextKeyOf(contextHint);
  const storable = word.original.length <= MAX_STORED_LENGTH;
  const stored = storable ? await deps.quickTranslationRepository.find(word.original, word.sourceLang, langs, key) : [];
  const missing = langs.filter((lang) => !stored.some((entry) => entry.lang === lang));
  const fresh =
    missing.length === 0
      ? null
      : await requestQuickAnswer(deps.ai, {
          text: word.original,
          sourceLang: word.sourceLang,
          sentence: word.inputType === "sentence",
          langs: missing,
          model: (await deps.settings.getQuickLookupConfig()).modelId || (await resolveDefaultAIModel(deps.settings)),
          userId,
          ...(contextHint ? { contextHint } : {}),
        });
  const translations = fresh?.translations ?? [];
  if (storable) await deps.quickTranslationRepository.save(word.original, word.sourceLang, translations, key);
  return [...stored, ...translations].map(({ lang, text }) => ({ lang, text }));
}
