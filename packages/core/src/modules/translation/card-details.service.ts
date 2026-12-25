/**
 * The folded parts of a card made with `deferDetails`, one request per part: examples and notes for one language, or
 * the note about the source word. They use the full card's own prompts and schemas, so a part asked for later reads
 * the same as one that came with the card.
 */
import type { GenerateObjectFn } from "../../ports/ai.port.js";
import type { TranslationOutputConfig } from "../../shared/types.js";
import { validateExamples, validateSourceUsageExamples } from "../validation/validators/example.validator.js";
import { SOURCE_DETAILS } from "./deferred-details.js";
import {
  buildMetadataPrompt,
  buildMetadataStrictPrompt,
  buildSingleLanguagePrompt,
  buildSingleLanguageStrictPrompt,
} from "./prompt.builder.js";
import { withoutLeakingRecallHint } from "./recall-hint.js";
import { buildLanguageTranslationSchema, buildMetadataSchema } from "./schemas/translation.schema.js";
import type { InputType, LanguageTranslation, SourceUsage, TranslateOutput, TranslationRequest } from "./types.js";

export interface CardDetailsInput {
  output: TranslateOutput;
  /** One of the card's `deferredDetails`. */
  part: string;
  nativeLang: string;
  inputType: InputType;
  /** The learner's template, as for a new card. */
  outputConfig: TranslationOutputConfig;
  model: string;
  userId?: number;
}

/** Everything here is on the card already; asking for it again would only pay for it twice. */
const ALREADY_ON_CARD: TranslationOutputConfig = {
  includeSynonyms: false,
  includeEquivalentNote: false,
  includeNativeSynonyms: false,
  includeEmoji: false,
  includeNativeMeaning: false,
  deferDetails: false,
};

/** The sense the card shows: without it, examples for "bank" could be about a river under a card about money. */
function cardSense(output: TranslateOutput): string | undefined {
  const known = Object.entries(output.translations).map(([lang, { text }]) => `${lang}: ${JSON.stringify(text)}`);
  const meaning = output.senses?.items[0]?.anchor ?? output.nativeMeaning;
  if (!meaning && known.length === 0) return undefined;
  return `${meaning ?? "the one these translations share"}${known.length > 0 ? ` (translated as ${known.join(", ")})` : ""}`;
}

/** The card with one more part on it. */
export async function generateCardDetails(
  input: CardDetailsInput,
  generateObjectFn: GenerateObjectFn,
): Promise<TranslateOutput> {
  const { output, part, nativeLang, inputType, model, userId } = input;
  const request: TranslationRequest = {
    text: output.original,
    sourceLang: output.sourceLang,
    targetLangs: Object.keys(output.translations),
    nativeLang,
    inputType,
    outputConfig: { ...input.outputConfig, ...ALREADY_ON_CARD },
    senseAnchor: cardSense(output),
  };
  const options = { frequencyPenalty: 0, ...(userId !== undefined ? { userId } : {}) };
  const deferredDetails = (output.deferredDetails ?? []).filter((waiting) => waiting !== part);

  if (part === SOURCE_DETAILS) {
    const usage = output.sourceUsage;
    if (!usage) throw new Error("The card has no source block to complete");
    const schema = buildMetadataSchema(request.outputConfig, true, true, true);
    const sense = `\n\nThis card covers exactly one sense of the word: ${request.senseAnchor}. Explain and illustrate that sense.`;
    const ask = async (prompt: string) =>
      (await generateObjectFn(prompt + sense, schema, model, options)).sourceUsage as SourceUsage;
    const wrongExamples = (candidate: SourceUsage) =>
      validateSourceUsageExamples(candidate.examples ?? [], output.original).errors.map((error) => error.message);

    let fresh = await ask(buildMetadataPrompt(request, false, false));
    const errors = wrongExamples(fresh);
    if (errors.length > 0) fresh = await ask(buildMetadataStrictPrompt(request, errors, false, false));
    return {
      ...output,
      deferredDetails,
      sourceUsage: withoutLeakingRecallHint(
        {
          ...usage,
          explanation: fresh.explanation,
          examples: fresh.examples ?? [],
          recallHint: fresh.recallHint ?? null,
        },
        output,
      ),
    };
  }

  const shown = output.translations[part];
  if (!shown) throw new Error(`The card has no translation into ${part}`);
  const schema = buildLanguageTranslationSchema(request.outputConfig, part !== nativeLang, true);
  const synonyms = shown.synonyms.map(({ text }) => JSON.stringify(text)).join(", ");
  const settled = `\n\nThe translation is already settled and shown to the learner: ${JSON.stringify(shown.text)}${synonyms ? ` (synonyms: ${synonyms})` : ""}. Return exactly that as "text" and write every other field about it.`;
  const ask = async (prompt: string) =>
    (await generateObjectFn(prompt + settled, schema, model, options)) as Partial<LanguageTranslation>;
  const wrongExamples = (candidate: Partial<LanguageTranslation>) =>
    validateExamples(candidate.examples ?? [], shown.text, shown.expressionType ?? undefined)
      // "first-example" also rejects correct inflected words, so it never costs a second request.
      .errors.filter((error) => error.rule !== "first-example")
      .map((error) => error.message);

  let fresh = await ask(buildSingleLanguagePrompt(request, part));
  const errors = request.outputConfig?.includeExamples === false ? [] : wrongExamples(fresh);
  if (errors.length > 0) fresh = await ask(buildSingleLanguageStrictPrompt(request, part, errors));
  return {
    ...output,
    deferredDetails,
    translations: {
      ...output.translations,
      [part]: {
        ...shown,
        examples: fresh.examples ?? [],
        usageNote: fresh.usageNote ?? null,
        alternatives: fresh.alternatives ?? null,
        connotationWarning: fresh.connotationWarning ?? null,
      },
    },
  };
}
