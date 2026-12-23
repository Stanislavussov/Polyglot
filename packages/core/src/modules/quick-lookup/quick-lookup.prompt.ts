import { z } from "zod";
import type { AIPort } from "../../ports/ai.port.js";
import type { QuickTranslationEntry } from "../../ports/quick-translation.repository.js";
import { getLanguageName } from "../i18n/language-registry.js";
import { contextPrompt } from "./lookup-context.js";
import { couldBeWrittenIn } from "./lookup-languages.js";

// The model fills every place it is given: a second synonym was a loose one ("bank / storage") in measurement.
export const MAX_SYNONYMS = 1;
// Hard limits, enforced by the provider: a word and a synonym fit several times over.
const BASE_TOKENS = 60;
const TOKENS_PER_LANGUAGE = 100;
/** A reader waits for a word, not for a card: past this they have already guessed it. */
const LOOKUP_BUDGET_MS = 10_000;

// Field names unlike any other schema's, so a schema-matching AI double never confuses them.
const quickLookupSchema = z.object({
  fits: z.boolean(),
  textLang: z.string(),
  real: z.boolean(),
  lookups: z.array(z.object({ lang: z.string(), word: z.string(), syn: z.array(z.string()) })),
});

export interface QuickLookupQuestion {
  text: string;
  /** Likely language of the text; the answer says which it really is. */
  guess: string | undefined;
  /** Where nothing points at one language: those the learner reads that the word can be in. */
  possible: readonly string[];
  targetLangs: readonly string[];
  /** The sentence the word was selected in. */
  context: string | undefined;
  model: string;
  userId: number;
}

export interface QuickLookupReply {
  sourceLang: string;
  entries: QuickTranslationEntry[];
}

export function buildQuickLookupPrompt({ text, guess, possible, targetLangs, context }: QuickLookupQuestion): string {
  const targets = targetLangs.map((lang) => `${getLanguageName(lang)} = "${lang}"`).join(", ");
  const codes = targetLangs.map((lang) => `"${lang}"`).join(", ");
  const likely = guess ? [guess] : possible;
  const names = likely.map((lang) => getLanguageName(lang)).join(" or ");
  // Said as a fact the model may only object to: as a hint, Czech "les" and "most" on a Czech page
  // came back as French "les" and English "most".
  const task = guess
    ? `Translate the ${names} word ${JSON.stringify(text)}, selected on a ${names} web page, into: ${targets}.
Other languages may have the same word with another meaning: ignore them.`
    : `Translate the text ${JSON.stringify(text)}, selected on a web page, into: ${targets}.${names ? `\nIt is most likely ${names}.` : ""}`;
  const fits = guess
    ? `would a ${names} dictionary list ${JSON.stringify(text)}, in any form or case? A loanword counts; a word only other languages have does not`
    : "false";
  const codeOf = (langs: readonly string[]) => langs.map((lang) => `"${lang}"`).join(" or ");
  return `${task}${context ? `\n${contextPrompt(context)}` : ""}

Return JSON:
"fits": ${fits}.
"textLang": ${likely.length > 0 ? `${codeOf(likely)}${guess ? ' when "fits"' : " when it is a word there"}, else the` : "the"} ISO 639-1 code of the text's language.
"real": false when it is gibberish or a code, not words of any language; true otherwise.
"lookups": exactly ${targetLangs.length}, one per "lang" ${codes}: "word" the single ${context ? "translation that fits the sentence" : "most usual translation"} into that language as a dictionary gives it, no notes, "syn" its closest synonym in that same language, [] when none.`;
}

/** One small call for every language; null when the text means nothing or no language was answered. */
export async function askQuickLookup(
  ai: Pick<AIPort, "generateObject">,
  question: QuickLookupQuestion,
): Promise<QuickLookupReply | null> {
  const answer = await ai.generateObject(buildQuickLookupPrompt(question), quickLookupSchema, question.model, {
    hardMaxTokens: BASE_TOKENS + TOKENS_PER_LANGUAGE * question.targetLangs.length,
    maxRetries: 1,
    budgetMs: LOOKUP_BUDGET_MS,
    userId: question.userId,
  });
  if (!answer.real) return null;
  const entries: QuickTranslationEntry[] = [];
  for (const lang of question.targetLangs) {
    const found = answer.lookups.find((entry) => entry.lang === lang);
    const word = found?.word.trim();
    if (!found || !word) continue;
    const synonyms = [...new Set(found.syn.map((item) => item.trim()))].filter((item) => item !== "" && item !== word);
    entries.push({ lang, text: word, synonyms: synonyms.slice(0, MAX_SYNONYMS) });
  }
  if (entries.length === 0) return null;
  const named = answer.fits && question.guess ? question.guess : answer.textLang.trim().toLowerCase();
  // A made-up code must not become a cache key or a language to save under.
  // Nor may one whose alphabet the word is not written in: Czech "okno" came back as Russian.
  const plausible = /^[a-z]{2,3}$/.test(named) && couldBeWrittenIn(question.text, named);
  const sourceLang = plausible ? named : (question.guess ?? question.possible[0]);
  return sourceLang ? { sourceLang, entries } : null;
}
