import { errorFields, logEvent } from "../../observability/events.js";
import type { ServiceContainer } from "../../ports/container.js";
import { defaultFeatureAccess } from "../../ports/feature-access.port.js";
import type { NewLearningMistake } from "../../ports/learning-mistake.repository.js";
import type { User } from "../../ports/user.repository.js";
import { FEATURE_KEYS } from "../entitlements/entitlements.js";
import { splitSentences } from "./speech-text.js";

const MAX_CONTEXT_CHARS = 300;

/** The sentence the fragment sits in: a review card shows the mistake where it was made, not the whole essay. */
export function sentenceAround(text: string, fragment: string): string {
  const sentence = splitSentences(text).find((part) => part.includes(fragment));
  const context = sentence ?? text;
  return context.length > MAX_CONTEXT_CHARS ? `${context.slice(0, MAX_CONTEXT_CHARS - 1)}…` : context;
}

/** A grammar check's findings as mistakes to review — the same queue the conversation fills. */
export function writtenMistakes(input: {
  userId: number;
  lang: string;
  text: string;
  issues: readonly { fragment: string; correction: string; category: string; explanation: string; example: string }[];
}): NewLearningMistake[] {
  return input.issues
    .filter((issue) => issue.fragment.trim() && issue.correction.trim())
    .map((issue) => ({
      userId: input.userId,
      source: "grammar_check",
      sessionId: null,
      turnId: null,
      lang: input.lang,
      context: sentenceAround(input.text, issue.fragment),
      fragment: issue.fragment,
      correction: issue.correction,
      category: issue.category,
      explanation: issue.explanation,
      example: issue.example,
    }));
}

/**
 * Saves a grammar check's findings for learners who have "My mistakes" (role-gated with live
 * conversation while it is tested). Never throws: the check's answer must not wait on this.
 */
export async function keepWrittenMistakes(
  deps: Pick<ServiceContainer, "featureAccess" | "learningMistakeRepository">,
  user: User,
  input: { text: string; lang: string; issues: Parameters<typeof writtenMistakes>[0]["issues"]; channel: string },
): Promise<void> {
  if (input.issues.length === 0) return;
  try {
    const access = deps.featureAccess ?? defaultFeatureAccess;
    if (!(await access.checkFeatureAccess(user, FEATURE_KEYS.liveConversation)).hasAccess) return;
    await deps.learningMistakeRepository.addMany(
      writtenMistakes({ userId: user.id, lang: input.lang, text: input.text, issues: input.issues }),
    );
  } catch (err) {
    logEvent("mistakes.save_failed", { source: "grammar_check", channel: input.channel, ...errorFields(err) }, "error");
  }
}
