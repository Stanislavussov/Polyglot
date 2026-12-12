import { z } from "zod";
import { logEvent } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import { getLanguageName } from "../i18n/language-registry.js";
import type { TranslateOutput } from "../translation/types.js";

/** The plain translation and its synonyms, shown before the full card is ready. */
export interface QuickAnswer {
  lang: string;
  text: string;
  synonyms: string[];
}

const MAX_SYNONYMS = 4;
// Short on purpose: the answer is a word or two, and every token is time the learner waits.
const MAX_TOKENS = 200;

// Field names unlike any pipeline schema's, so a schema-matching AI double never confuses them.
const quickAnswerSchema = z.object({
  known: z.boolean(),
  quickTranslation: z.string(),
  quickSynonyms: z.array(z.string()),
});

/** The card's answer language: native for a studied word, the first studied language for a native one. */
export function quickAnswerLang(languages: {
  sourceLang: string;
  nativeLang: string;
  learningLangs: readonly string[];
  targetLangs: readonly string[];
}): string | undefined {
  const { sourceLang, nativeLang, learningLangs, targetLangs } = languages;
  if (sourceLang !== nativeLang && targetLangs.includes(nativeLang)) return nativeLang;
  return learningLangs.find((lang) => lang !== sourceLang && targetLangs.includes(lang));
}

export interface QuickAnswerRequest {
  text: string;
  sourceLang: string;
  sentence: boolean;
  model: string;
  userId: number;
  contextHint?: string;
}

export interface QuickAnswerInput extends QuickAnswerRequest {
  lang: string;
}

function buildQuickAnswerPrompt(input: QuickAnswerInput): string {
  const from = getLanguageName(input.sourceLang);
  const to = getLanguageName(input.lang);
  const context = input.contextHint ? `\nContext the learner gave: ${input.contextHint}` : "";
  const synonyms = input.sentence
    ? `"quickSynonyms": [].`
    : `"quickSynonyms": up to ${MAX_SYNONYMS} common ${to} synonyms of that translation, most usual first; [] when there are none.`;
  return `Translate from ${from} to ${to} for a language learner. Be brief.
Text: ${input.text}${context}

Return JSON:
"known": false when the text is not a real ${from} word, phrase or sentence as written (a typo, gibberish, another language); true otherwise.
"quickTranslation": the most common ${to} translation, as a dictionary would give it — only the translation, no notes.
${synonyms}`;
}

/** One small AI call; null when the model does not know the text, answers nothing, or fails. */
export async function requestQuickAnswer(
  ai: Pick<AIPort, "generateObject">,
  input: QuickAnswerInput,
): Promise<QuickAnswer | null> {
  try {
    const answer = await ai.generateObject(buildQuickAnswerPrompt(input), quickAnswerSchema, input.model, {
      maxTokens: MAX_TOKENS,
      maxRetries: 0,
      userId: input.userId,
    });
    const text = answer.quickTranslation.trim();
    if (!answer.known || text === "") return null;
    const synonyms = input.sentence
      ? []
      : answer.quickSynonyms
          .map((synonym) => synonym.trim())
          .filter((synonym) => synonym !== "" && synonym !== text)
          .slice(0, MAX_SYNONYMS);
    return { lang: input.lang, text, synonyms };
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

/** The card so far with the quick answer in the answer's block, until the pipeline sends a translation of its own. */
export function withQuickAnswer(partial: TranslateOutput, quick: QuickAnswer): TranslateOutput {
  if (partial.translations[quick.lang]?.text.trim()) return partial;
  return {
    ...partial,
    translations: {
      ...partial.translations,
      [quick.lang]: { text: quick.text, synonyms: quick.synonyms.map((text) => ({ text })), examples: [] },
    },
  };
}

export type QuickAnswerOutcome = "shown" | "none" | "late" | "withheld";

/**
 * Previews for one card with the quick answer folded in: asked for at once, shown the moment
 * it lands, kept in every later preview until the pipeline sends its own translation.
 */
export function startQuickPreviews(options: {
  ai: Pick<AIPort, "generateObject">;
  request: QuickAnswerRequest;
  /** No answer language, no quick call. */
  lang: string | undefined;
  show: (partial: TranslateOutput) => void;
  log: (outcome: QuickAnswerOutcome, fields: { lang: string; ms: number }) => void;
  now: () => number;
}): { fromPipeline: (partial: TranslateOutput, withheld?: boolean) => void; settle: () => void } {
  const { request, lang, show, now } = options;
  let quick: QuickAnswer | null = null;
  let latest: TranslateOutput = {
    original: request.text,
    sourceLang: request.sourceLang,
    nativeSynonyms: [],
    translations: {},
  };
  let withheld = false;
  let settled = false;

  if (lang !== undefined) {
    const startedAt = now();
    void requestQuickAnswer(options.ai, { ...request, lang }).then((answer) => {
      options.log(answer === null ? "none" : settled ? "late" : withheld ? "withheld" : "shown", {
        lang,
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
