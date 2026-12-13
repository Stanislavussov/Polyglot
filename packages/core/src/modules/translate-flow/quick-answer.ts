import { z } from "zod";
import { logEvent } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import { getLanguageName } from "../i18n/language-registry.js";
import type { TranslateOutput } from "../translation/types.js";

/** The word in one language with its synonyms, shown before the full card is ready. */
export interface QuickTranslation {
  lang: string;
  text: string;
  synonyms: string[];
}

export interface QuickAnswer {
  translations: QuickTranslation[];
  /** Synonyms of the word itself, in its own language. */
  sourceSynonyms: string[];
}

const MAX_SYNONYMS = 4;
// Short on purpose: a word or two per language, and every token is time the learner waits.
const TOKENS_PER_LANGUAGE = 120;
const SOURCE_SYNONYM_TOKENS = 60;

// Field names unlike any pipeline schema's, so a schema-matching AI double never confuses them.
const quickAnswerSchema = z.object({
  known: z.boolean(),
  quickTranslations: z.array(z.object({ lang: z.string(), text: z.string(), synonyms: z.array(z.string()) })),
  sourceSynonyms: z.array(z.string()),
});

export interface QuickAnswerRequest {
  text: string;
  sourceLang: string;
  sentence: boolean;
  model: string;
  userId: number;
  contextHint?: string;
}

export interface QuickAnswerInput extends QuickAnswerRequest {
  langs: readonly string[];
}

function buildQuickAnswerPrompt(input: QuickAnswerInput): string {
  const from = getLanguageName(input.sourceLang);
  const langs = input.langs.map((lang) => `"${lang}" (${getLanguageName(lang)})`).join(", ");
  const context = input.contextHint ? `\nContext the learner gave: ${input.contextHint}` : "";
  const synonyms = input.sentence
    ? `"synonyms": [].`
    : `"synonyms": up to ${MAX_SYNONYMS} common synonyms of that translation in the same language, most usual first; [] when there are none.`;
  const sourceSynonyms = input.sentence
    ? `"sourceSynonyms": [].`
    : `"sourceSynonyms": up to ${MAX_SYNONYMS} common synonyms of the text itself in ${from}, most usual first; [] when there are none.`;
  return `Translate from ${from} into each of: ${langs}. For a language learner; be brief.
Text: ${input.text}${context}

Return JSON:
"known": false when the text is not a real ${from} word, phrase or sentence as written (a typo, gibberish, another language); true otherwise.
"quickTranslations": one entry per language above, in that order, each with
  "lang": the language code as given,
  "text": the most common translation, as a dictionary would give it — only the translation, no notes,
  ${synonyms}
${sourceSynonyms}`;
}

function cleanSynonyms(synonyms: string[], text: string): string[] {
  const cleaned = synonyms.map((synonym) => synonym.trim()).filter((synonym) => synonym !== "" && synonym !== text);
  return [...new Set(cleaned)].slice(0, MAX_SYNONYMS);
}

/** One small AI call for every language; null when the model does not know the text, answers nothing, or fails. */
export async function requestQuickAnswer(
  ai: Pick<AIPort, "generateObject">,
  input: QuickAnswerInput,
): Promise<QuickAnswer | null> {
  try {
    const answer = await ai.generateObject(buildQuickAnswerPrompt(input), quickAnswerSchema, input.model, {
      maxTokens: TOKENS_PER_LANGUAGE * input.langs.length + SOURCE_SYNONYM_TOKENS,
      maxRetries: 0,
      userId: input.userId,
    });
    if (!answer.known) return null;
    const translations: QuickTranslation[] = [];
    for (const entry of answer.quickTranslations) {
      const text = entry.text.trim();
      if (text === "" || !input.langs.includes(entry.lang) || translations.some((t) => t.lang === entry.lang)) continue;
      translations.push({
        lang: entry.lang,
        text,
        synonyms: input.sentence ? [] : cleanSynonyms(entry.synonyms, text),
      });
    }
    if (translations.length === 0) return null;
    return {
      translations,
      sourceSynonyms: input.sentence ? [] : cleanSynonyms(answer.sourceSynonyms, input.text.trim()),
    };
  } catch (error) {
    // The full card is still on its way; a missing quick answer only means a longer wait.
    logEvent(
      "translation.quick_answer.failed",
      { reason: error instanceof Error ? error.message : String(error) },
      "warn",
    );
    return null;
  }
}

/** The card so far with the quick answer wherever the pipeline has not sent its own part yet. */
export function withQuickAnswer(partial: TranslateOutput, quick: QuickAnswer): TranslateOutput {
  const missing = quick.translations.filter((entry) => !partial.translations[entry.lang]?.text.trim());
  const filled = Object.fromEntries(
    missing.map((entry) => [
      entry.lang,
      { text: entry.text, synonyms: entry.synonyms.map((text) => ({ text })), examples: [] },
    ]),
  );
  const sourceUsage =
    partial.sourceUsage ??
    (quick.sourceSynonyms.length > 0
      ? { explanation: "", synonyms: quick.sourceSynonyms.map((text) => ({ text })), examples: [] }
      : undefined);
  if (missing.length === 0 && sourceUsage === partial.sourceUsage) return partial;
  return {
    ...partial,
    ...(sourceUsage ? { sourceUsage } : {}),
    translations: { ...partial.translations, ...filled },
  };
}

export type QuickAnswerOutcome = "shown" | "none" | "late" | "withheld";

/**
 * Previews for one card with the quick answer folded in: asked for at once, shown the moment
 * it lands, kept in every later preview until the pipeline sends its own translation per language.
 */
export function startQuickPreviews(options: {
  ai: Pick<AIPort, "generateObject">;
  request: QuickAnswerRequest;
  /** No language, no quick call. */
  langs: readonly string[];
  show: (partial: TranslateOutput) => void;
  log: (outcome: QuickAnswerOutcome, fields: { languages: number; ms: number }) => void;
  now: () => number;
}): { fromPipeline: (partial: TranslateOutput, withheld?: boolean) => void; settle: () => void } {
  const { request, langs, show, now } = options;
  let quick: QuickAnswer | null = null;
  let latest: TranslateOutput = {
    original: request.text,
    sourceLang: request.sourceLang,
    nativeSynonyms: [],
    translations: {},
  };
  let withheld = false;
  let settled = false;

  if (langs.length > 0) {
    const startedAt = now();
    void requestQuickAnswer(options.ai, { ...request, langs }).then((answer) => {
      options.log(answer === null ? "none" : settled ? "late" : withheld ? "withheld" : "shown", {
        languages: answer?.translations.length ?? 0,
        ms: now() - startedAt,
      });
      if (answer === null || settled || withheld) return;
      quick = answer;
      show(withQuickAnswer(latest, answer));
    });
  }

  return {
    fromPipeline: (partial, held) => {
      // A word the pipeline is about to ask about must not keep a confident answer on screen.
      if (held) withheld = true;
      latest = partial;
      show(quick && !withheld ? withQuickAnswer(partial, quick) : partial);
    },
    settle: () => {
      settled = true;
    },
  };
}
