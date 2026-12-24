import {
  type ConversationReview,
  type LearningMistake,
  mistakeCategoryLabel,
  RESOLVE_STREAK,
  type SupportedLang,
  t,
} from "@polyglot/core";
import { esc } from "./card-sections.js";

/** Starts mistake practice from outside the hub: under a call review or a finished deck. */
export const MISTAKES_PRACTICE_CALLBACK = "mst:go";

type CardMistake = Pick<
  LearningMistake,
  "context" | "fragment" | "correction" | "category" | "explanation" | "example"
>;

/** The sentence with the wrong part underlined; a fragment the sentence lost (edited, trimmed) stays plain. */
function markedContext(m: Pick<LearningMistake, "context" | "fragment">): string {
  const at = m.fragment ? m.context.indexOf(m.fragment) : -1;
  if (at < 0) return esc(m.context);
  const end = at + m.fragment.length;
  return `${esc(m.context.slice(0, at))}<u>${esc(m.fragment)}</u>${esc(m.context.slice(end))}`;
}

/** Front of a "fix the phrase" card: the learner's own sentence and what went wrong in it. */
export function renderMistakeQuestion(m: CardMistake, lang: SupportedLang): string {
  const wrong = t("mistakeCardWrong", lang, { fragment: `<b>${esc(m.fragment)}</b>` });
  return [
    `<b>${esc(t("mistakeCardPrompt", lang))}</b>`,
    "",
    `«${markedContext(m)}»`,
    "",
    `${wrong} · ${esc(mistakeCategoryLabel(m.category, lang))}`,
  ].join("\n");
}

/** Back of the card: the question, then the fix, why, and an example. */
export function renderMistakeAnswer(m: CardMistake, lang: SupportedLang): string {
  const lines = [renderMistakeQuestion(m, lang), "", `✅ <b>${esc(m.correction)}</b>`];
  if (m.explanation) lines.push(esc(m.explanation));
  if (m.example) lines.push(`${t("grammarCheckExampleLabel", lang)} <i>${esc(m.example)}</i>`);
  return lines.join("\n");
}

export function renderMistakeVerdict(result: { resolved: boolean; streak: number }, lang: SupportedLang): string {
  if (result.resolved) return t("mistakeFixed", lang);
  if (result.streak === 0) return t("mistakeAgain", lang);
  return t("mistakeStreak", lang, { streak: result.streak, total: RESOLVE_STREAK });
}

/** The post-call review as a chat message: the summary and the few mistakes worth fixing first. */
export function renderTalkReview(
  review: Pick<ConversationReview, "summary">,
  mistakes: readonly Pick<LearningMistake, "fragment" | "correction">[],
  lang: SupportedLang,
): string {
  const lines = [`<b>${esc(t("talkReviewTitle", lang))}</b>`];
  if (review.summary) lines.push("", esc(review.summary));
  lines.push("");
  if (mistakes.length === 0) {
    lines.push(esc(t("talkReviewNoMistakes", lang)));
  } else {
    lines.push(`<b>${esc(t("talkReviewMistakes", lang))}</b>`);
    for (const m of mistakes) lines.push(`• <s>${esc(m.fragment)}</s> → <b>${esc(m.correction)}</b>`);
  }
  return lines.join("\n");
}
