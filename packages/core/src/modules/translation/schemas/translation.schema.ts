/**
 * Zod schemas for translation request and AI response.
 *
 * translationResultSchema is the single source of truth —
 * prompt output and TypeScript types are derived from it.
 */
import { z } from "zod";
import { blockOutputConfig } from "../deferred-details.js";
import type { TranslationOutputConfig } from "../types.js";

/** Valid expression type values */
const expressionTypeEnum = z.enum(["literal", "idiomatic_equivalent"]);

/** Zod schema for a synonym */
export const synonymSchema = z.object({
  text: z.string().min(1, "Synonym text is required"),
});

/** Zod schema for an example sentence */
export const exampleSchema = z.object({
  context: z.string().min(1, "Example context is required"),
  target: z.string().min(1, "Example target sentence is required"),
  native: z.string().min(1, "Example native sentence is required").nullish(),
});

/** Zod schema for source-language usage help in reverse-learning translations */
export const sourceUsageSchema = z.object({
  // Canonical citation form of the source headword (e.g. German "die Arbeit").
  // Optional/display-only — absent responses fall back to the raw input.
  headword: z.string().nullish(),
  explanation: z.string().min(1, "Source usage explanation is required"),
  synonyms: z.array(synonymSchema),
  examples: z.array(exampleSchema),
  recallHint: z.string().nullish(),
});

function buildExampleSchema(requireNative: boolean) {
  return z.object({
    context: z.string().min(1, "Example context is required"),
    target: z.string().min(1, "Example target sentence is required"),
    native: requireNative
      ? z.string().min(1, "Example native sentence is required")
      : z.string().min(1, "Example native sentence is required").nullish(),
  });
}

/** Zod schema for a translation variant (alternative translation) */
export const translationVariantSchema = z.object({
  text: z.string().min(1, "Variant text is required"),
  synonyms: z.array(synonymSchema),
});

/**
 * Zod schema for a single language translation.
 *
 * Uses .nullish() (nullable + optional) so it accepts both null (from AI strict
 * mode) and undefined (from manually constructed objects in tests/validation).
 * For the AI-facing schema sent via generateObject, see buildLanguageTranslationSchema
 * which uses .nullable() only (all fields required, satisfying strict mode).
 */
export const languageTranslationSchema = z.object({
  text: z.string().min(1, "Translation text is required"),
  synonyms: z.array(synonymSchema),
  examples: z.array(exampleSchema).min(1, "At least one example is required"),
  expressionType: expressionTypeEnum.nullish().default("literal"),
  equivalentNote: z.string().nullish(),
  usageNote: z.string().nullish(),
  alternatives: z.array(translationVariantSchema).nullish(),
  connotationWarning: z.string().nullish(),
});

/** Zod schema for validating a translation request */
export const translationRequestSchema = z.object({
  text: z.string().min(1, "Text is required"),
  sourceLang: z.string().min(2, "Source language is required"),
  targetLangs: z
    .array(z.string().min(2))
    .min(1, "At least one target language is required")
    .max(4, "Maximum 4 target languages allowed"),
  topic: z.string().optional(),
});

/**
 * Zod schema for the full AI translation result.
 * Matches BRD § 10 AI Response Schema.
 *
 * Structure:
 * {
 *   emoji: "🩺",
 *   nativeSynonyms: [{ text: "хитрый" }, ...],
 *   translations: {
 *     "cs": { text, synonyms, examples },
 *   }
 * }
 */
export const translationResultSchema = z.object({
  emoji: z.string().min(1, "Emoji is required"),
  nativeMeaning: z.string().min(1, "Native meaning is required").nullish(),
  sourceUsage: sourceUsageSchema.nullish(),
  nativeSynonyms: z.array(synonymSchema),
  translations: z.object({}).catchall(languageTranslationSchema),
});

function buildSourceUsageSchema(config?: TranslationOutputConfig, requireExampleNative = false) {
  const includeExamples = config?.includeExamples !== false;
  const includeSynonyms = config?.includeSynonyms !== false;
  if (config?.deferDetails) {
    return z.object({
      headword: z.string().nullish(),
      synonyms: includeSynonyms ? z.array(synonymSchema) : z.array(synonymSchema).optional(),
    });
  }

  return z.object({
    headword: z.string().nullish(),
    explanation: z.string().min(1, "Source usage explanation is required"),
    synonyms: includeSynonyms ? z.array(synonymSchema) : z.array(synonymSchema).optional(),
    examples: includeExamples
      ? z.array(buildExampleSchema(requireExampleNative)).min(1)
      : z.array(exampleSchema).optional(),
    // Nullable, never required-non-empty: a hint the model cannot write without
    // giving the meaning away is better absent than a failed card.
    recallHint: z.string().nullish(),
  });
}

/**
 * Build a per-language translation schema, optionally relaxing validation
 * for fields disabled by TranslationOutputConfig.
 *
 * When a field is disabled (e.g. includeExamples: false), the schema
 * accepts empty arrays / missing fields instead of requiring them.
 *
 * @param outputConfig - Optional output config to relax disabled fields
 * @param requireExampleNative - Require "native" on examples (non-native targets)
 * @param requireUsageNote - Require usageNote field
 * @param isMinimalNativeTarget - When true, examples and usageNote are omitted: sourceUsage
 *   already carries both for a word from a learning language. The sections a user can toggle
 *   on the card stay, or their switches would do nothing in this direction.
 * @returns Zod schema for a single language translation entry
 */
export function buildLanguageTranslationSchema(
  outputConfig?: TranslationOutputConfig,
  requireExampleNative = false,
  requireUsageNote = false,
  isMinimalNativeTarget = false,
) {
  const config = blockOutputConfig(outputConfig, isMinimalNativeTarget);
  const includeExamples = config?.includeExamples !== false && !isMinimalNativeTarget;
  const includeSynonyms = config?.includeSynonyms !== false || isMinimalNativeTarget;
  const includeAlternatives = config?.includeAlternatives !== false;
  const includeEquivalentNote = config?.includeEquivalentNote !== false;
  const includeUsageNote = config?.includeUsageNote !== false && !isMinimalNativeTarget;
  const includeConnotationWarning = config?.includeConnotationWarning !== false;

  const shape = {
    text: z.string().min(1, "Translation text is required"),
    ...(includeSynonyms && { synonyms: z.array(synonymSchema) }),
    ...(includeExamples && {
      examples: z.array(buildExampleSchema(requireExampleNative)).min(1, "At least one example is required"),
    }),
    ...(includeEquivalentNote && {
      expressionType: expressionTypeEnum.nullable(),
      equivalentNote: z.string().nullable(),
    }),
    ...(includeUsageNote && requireUsageNote && { usageNote: z.string().min(1, "Usage note is required") }),
    ...(includeAlternatives && { alternatives: z.array(translationVariantSchema).nullable() }),
    ...(includeConnotationWarning && { connotationWarning: z.string().nullable() }),
  };

  return z.object(shape);
}

/**
 * Build a translation result schema with required language keys.
 *
 * Unlike the generic translationResultSchema (which accepts any keys),
 * this schema explicitly requires specific language keys. This helps
 * AI models (via Vercel AI SDK's structured output) produce all
 * expected translations instead of returning partial/empty objects.
 *
 * @param targetLangs - Language codes that must be present (e.g. ["cs", "en", "es"])
 * @param config - Optional output config to relax disabled fields
 * @param requireNative - Require top-level nativeMeaning
 * @param requireSourceUsage - Require top-level sourceUsage
 * @param nativeLang - User's native language code (used to detect native target block)
 * @param requireUsageNote - Require usageNote in each non-minimal target block
 * @param sourceLang - Source language code; when it differs from nativeLang, the native
 *   target block is built without examples and usageNote since the user already knows
 *   their native language and sourceUsage provides examples.
 * @returns Zod schema with explicit required language keys
 */
export function buildTranslationResultSchema(
  targetLangs: string[],
  config?: TranslationOutputConfig,
  requireNative = false,
  requireSourceUsage = false,
  nativeLang?: string,
  requireUsageNote = false,
  sourceLang?: string,
) {
  const isLearningSource = sourceLang !== undefined && nativeLang !== undefined && sourceLang !== nativeLang;
  const langEntries: Record<string, ReturnType<typeof buildLanguageTranslationSchema>> = {};
  for (const lang of targetLangs) {
    const isMinimalNativeTarget = isLearningSource && lang === nativeLang;
    langEntries[lang] = buildLanguageTranslationSchema(
      config,
      requireNative && lang !== nativeLang,
      requireUsageNote,
      isMinimalNativeTarget,
    );
  }

  const includeNativeSynonyms = config?.includeNativeSynonyms !== false;
  const includeEmoji = config?.includeEmoji !== false;
  const includeNativeMeaning = config?.includeNativeMeaning !== false;
  return z.object({
    ...(includeEmoji && { emoji: z.string().min(1, "Emoji is required") }),
    ...(requireNative && includeNativeMeaning && { nativeMeaning: z.string().min(1, "Native meaning is required") }),
    ...(requireSourceUsage && { sourceUsage: buildSourceUsageSchema(config, requireNative) }),
    ...(includeNativeSynonyms && { nativeSynonyms: z.array(synonymSchema) }),
    translations: z.object(langEntries),
  });
}

/**
 * Build a metadata-only schema for the parallel metadata AI call.
 *
 * Returns a schema for emoji, nativeMeaning, sourceUsage, and nativeSynonyms —
 * the top-level fields that are language-independent. Used alongside
 * per-language calls that each produce a single LanguageTranslation block.
 */
export function buildMetadataSchema(
  config?: TranslationOutputConfig,
  requireNative = false,
  requireSourceUsage = false,
  requireExampleNative = false,
  assessExistence = false,
  includeSenseAnchor = false,
  /** The card's languages when it lists the word's meanings; each meaning is explained in all of them. */
  senseLangs?: readonly string[],
) {
  const includeNativeSynonyms = config?.includeNativeSynonyms !== false;
  const includeEmoji = config?.includeEmoji !== false;
  const includeNativeMeaning = config?.includeNativeMeaning !== false;
  return z.object({
    ...(includeEmoji && { emoji: z.string().min(1, "Emoji is required") }),
    ...(requireNative && includeNativeMeaning && { nativeMeaning: z.string().min(1, "Native meaning is required") }),
    ...(requireSourceUsage && { sourceUsage: buildSourceUsageSchema(config, requireExampleNative) }),
    ...(includeNativeSynonyms && { nativeSynonyms: z.array(synonymSchema) }),
    ...(includeSenseAnchor && {
      // The one sense the whole card renders; fed back into the per-language
      // prompts so no block drifts to a different sense of a polysemous word.
      // Nullable, never required-non-empty: a model that cannot name a sense
      // (an unrecognized headword, say) must be able to say so and let the card
      // generate unanchored, instead of failing schema validation and taking a
      // whole otherwise-good translation down with it.
      primarySense: z.string().nullable(),
    }),
    ...(senseLangs && {
      // Loose on purpose: a malformed list costs the card its meanings
      // (normalizeSenses drops it), never the translation itself.
      senses: z.array(
        z.object({
          anchor: z.string(),
          labels: z.object(Object.fromEntries(senseLangs.map((lang) => [lang, z.string()]))),
        }),
      ),
    }),
    ...(assessExistence && {
      // Task 70 — defense-in-depth existence guard. `sourceWordRecognized`
      // is false for misspellings, missing diacritics, and invented words.
      // `suggestedCorrection` holds the confident correct spelling (or null).
      sourceWordRecognized: z.boolean(),
      suggestedCorrection: z.string().nullable(),
    }),
  });
}

/** Inferred types from schemas for runtime validation */
export type TranslationRequestInput = z.infer<typeof translationRequestSchema>;
export type TranslationResultInput = z.infer<typeof translationResultSchema>;
export type LanguageTranslationInput = z.infer<typeof languageTranslationSchema>;
export type SynonymInput = z.infer<typeof synonymSchema>;
export type TranslationExampleInput = z.infer<typeof exampleSchema>;
export type TranslationVariantInput = z.infer<typeof translationVariantSchema>;
export type SourceUsageInput = z.infer<typeof sourceUsageSchema>;
