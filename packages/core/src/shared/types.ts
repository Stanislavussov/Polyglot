/**
 * Shared types used by multiple core modules.
 *
 * Types live here when two or more leaf modules need them,
 * preventing forbidden cross-module imports.
 */

/**
 * Controls which fields are included in the AI translation response.
 * All fields default to true (full output) when absent.
 * Set a field to false to omit it from the AI prompt entirely.
 */
export interface TranslationOutputConfig {
  /** Include 3 contextual example sentences (formal/colloquial/professional). Default: true */
  includeExamples?: boolean;
  /** Include 2–3 synonyms per language. Default: true */
  includeSynonyms?: boolean;
  /** Include up to 2 alternative translation variants. Default: true */
  includeAlternatives?: boolean;
  /** Include expressionType and equivalentNote for idiomatic expressions. Default: true */
  includeEquivalentNote?: boolean;
  /** Include regular native-language usage guidance for each target translation. Default: true */
  includeUsageNote?: boolean;
  /** Include connotation warnings for dangerous/misleading meanings. Default: true */
  includeConnotationWarning?: boolean;
  /** Include native-language synonyms for the source word (shown inline with source). Default: true */
  includeNativeSynonyms?: boolean;
  /** Request a top-level emoji for the card header. Default: true (sentences disable it). */
  includeEmoji?: boolean;
  /** Request a top-level native-language meaning/explanation. Default: true (sentences disable it). */
  includeNativeMeaning?: boolean;
  /**
   * Leave what a card folds away (examples, notes, alternatives, the note about the source word) for a later
   * request per part (`generateCardDetails`). Default: false, the whole card at once.
   */
  deferDetails?: boolean;
}
