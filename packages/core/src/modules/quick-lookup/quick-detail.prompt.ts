import { z } from "zod";
import type { AIPort } from "../../ports/ai.port.js";
import { getLanguageName } from "../i18n/language-registry.js";
import { contextPrompt } from "./lookup-context.js";
import type { DetailSectionId } from "./lookup-sections.js";

const MAX_LINES = 3;
// Enforced by the provider. Cyrillic and Kazakh take several times the tokens of the same English.
const HARD_MAX_TOKENS = 450;
const DETAIL_BUDGET_MS = 15_000;

// Field names unlike any other schema's, so a schema-matching AI double never confuses them.
const quickDetailSchema = z.object({
  understood: z.boolean(),
  detailLines: z.array(z.string()),
  wikiTitle: z.string(),
});

export interface QuickDetailQuestion {
  text: string;
  sourceLang: string;
  section: DetailSectionId;
  /** The language the reader reads the answer in. */
  lang: string;
  context: string | undefined;
  model: string;
  userId: number;
}

export interface QuickDetailReply {
  lines: string[];
  /** English Wikipedia title of the thing meant; the model's word for it, to be checked. */
  wikiTitle: string | null;
}

/** What each section asks for; `word` and `reader` are language names. */
const TASKS: Record<DetailSectionId, (word: string, reader: string) => string> = {
  meaning: (_word, reader) => `one line: a plain dictionary definition in ${reader}, at most 25 words`,
  about: (_word, reader) =>
    `one line in ${reader}, at most 35 words: what or who this is and what it is for, as an encyclopedia tells someone who never heard of it`,
  etymology: (_word, reader) =>
    `one line in ${reader}, at most 45 words: which language and older form it comes from and how it got its present meaning. Keep older forms in their own script. When the origin is unknown or disputed, say so instead of inventing one`,
  synonyms: (word) =>
    `first line: up to 4 ${word} synonyms separated by commas; second line: "≠ " and up to 2 ${word} antonyms. Leave out a line that has nothing true to say`,
  examples: (word, reader) =>
    `two lines, each a short everyday ${word} sentence with it, " — ", its ${reader} translation`,
  usage: (word, reader) =>
    `one line in ${reader}, at most 35 words: where people say it (formal, spoken, slang, professional), the ${word} words it usually goes with, and what learners get wrong`,
};

export function buildQuickDetailPrompt({ text, sourceLang, section, lang, context }: QuickDetailQuestion): string {
  const word = getLanguageName(sourceLang);
  const reader = getLanguageName(lang);
  const wiki =
    section === "about"
      ? `the exact title of the English Wikipedia article about this very thing, "" when there is none or you are not sure`
      : `always ""`;
  return `Someone reading a web page selected the ${word} text ${JSON.stringify(text)}.${context ? `\n${contextPrompt(context)}` : ""}

Return JSON:
"understood": false when it is gibberish or a code, not something people write; true otherwise.
"detailLines": ${TASKS[section](word, reader)}. Plain text, no markdown, no heading, do not start by repeating the word.
"wikiTitle": ${wiki}.
Be accurate: leave out what you are not sure of.`;
}

export async function askQuickDetail(
  ai: Pick<AIPort, "generateObject">,
  question: QuickDetailQuestion,
): Promise<QuickDetailReply | null> {
  const answer = await ai.generateObject(buildQuickDetailPrompt(question), quickDetailSchema, question.model, {
    hardMaxTokens: HARD_MAX_TOKENS,
    maxRetries: 1,
    budgetMs: DETAIL_BUDGET_MS,
    userId: question.userId,
  });
  if (!answer.understood) return null;
  const lines = answer.detailLines.map((line) => line.trim()).filter((line) => line !== "");
  if (lines.length === 0) return null;
  return { lines: lines.slice(0, MAX_LINES), wikiTitle: answer.wikiTitle.trim() || null };
}
