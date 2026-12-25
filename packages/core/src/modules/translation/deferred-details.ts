import type { TranslationOutputConfig } from "../../shared/types.js";

/** The part of a card about the source word itself; every other part is named by its target language. */
export const SOURCE_DETAILS = "source";

/**
 * What one language block asks for when the card defers its details. The native block of a studied word keeps its
 * few optional notes: they are usually empty, so a row to open would often open on nothing.
 */
export function blockOutputConfig(
  config: TranslationOutputConfig | undefined,
  isMinimalNativeTarget: boolean,
): TranslationOutputConfig | undefined {
  if (!config?.deferDetails || isMinimalNativeTarget) return config;
  return {
    ...config,
    includeExamples: false,
    includeAlternatives: false,
    includeUsageNote: false,
    includeConnotationWarning: false,
  };
}

/** The parts a card made with `deferDetails` leaves for later; none for a whole card. */
export function deferredParts(
  config: TranslationOutputConfig | undefined,
  card: { sourceLang: string; nativeLang?: string; targetLangs: readonly string[]; hasSourceUsage: boolean },
): string[] {
  if (!config?.deferDetails) return [];
  const isLearningSource = card.nativeLang !== undefined && card.sourceLang !== card.nativeLang;
  return [
    ...(card.hasSourceUsage ? [SOURCE_DETAILS] : []),
    ...card.targetLangs.filter((lang) => !(isLearningSource && lang === card.nativeLang)),
  ];
}
