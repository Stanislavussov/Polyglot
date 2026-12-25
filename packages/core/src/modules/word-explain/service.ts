import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { WordExplainConfig } from "../../ports/settings.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { getDailyWindowReset, getDailyWindowStart } from "../rate-limit/rate-limit.service.js";
import { findStarterWord } from "../starter-words/starter-words.js";
import { withoutNotes } from "../word-feed/options.js";
import { WORD_EXPLAIN_DAILY_CEILING } from "./config.js";
import { askGuesses, askReview, type ExplainedWord } from "./prompt.js";
import { sameWord, spokenWord } from "./rules.js";
import type { ExplainAnswer, ExplainWordRef } from "./types.js";

const DEFAULT_LEVEL = "B1";

export interface WordExplainDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings" | "getLanguageLevels">;
  vocabulary: Pick<VocabularyRepository, "findById">;
  languageCache: Pick<LanguageCachePort, "getAllLangs">;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export interface ExplainRequest {
  user: QuotaSubject;
  word: ExplainWordRef;
  language: string;
  description: string;
}

export type ExplainOutcome = ExplainAnswer | { status: "not_found" } | { status: "limit"; resetAt: Date };

/** How many descriptions this learner may give per day. A plan missing from the table gets 0. */
export function wordExplainLimit(user: QuotaSubject, config: Pick<WordExplainConfig, "dailyByPlan">): number {
  if (isUnlimitedRole(user.audienceGroup)) return WORD_EXPLAIN_DAILY_CEILING;
  const limit = config.dailyByPlan[user.subscriptionPlan];
  if (limit === null) return WORD_EXPLAIN_DAILY_CEILING;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, WORD_EXPLAIN_DAILY_CEILING) : 0;
}

async function findWord(
  { user, word, language }: ExplainRequest,
  nativeLang: string,
  deps: WordExplainDeps,
): Promise<ExplainedWord | null> {
  if ("starterId" in word) {
    const starter = findStarterWord(word.starterId, language, nativeLang);
    return starter && { text: starter.text, meaning: starter.translation };
  }
  const entry = await deps.vocabulary.findById(word.entryId);
  if (!entry || entry.userId !== user.id) return null;
  const idOf = new Map(deps.languageCache.getAllLangs().map((l) => [l.code, l.id]));
  const inLanguage = (code: string) =>
    entry.sourceLangId === idOf.get(code)
      ? entry.original
      : entry.translations.find((translation) => translation.targetLangId === idOf.get(code))?.text;
  const text = inLanguage(language);
  if (!text) return null;
  const meaning = inLanguage(nativeLang) ?? entry.nativeMeaning ?? entry.translations[0]?.text ?? text;
  return { text: withoutNotes(text), meaning };
}

/** One description of a word: does somebody who does not know it guess it, or a judge who does find it good enough? */
export async function explainWord(request: ExplainRequest, deps: WordExplainDeps): Promise<ExplainOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user, language } = request;
  const description = request.description.trim();

  const settings = await deps.users.getSettings(user.id);
  if (!settings?.learningLangs.includes(language)) return { status: "not_found" };
  const word = await findWord(request, settings.nativeLang, deps);
  if (!word) return { status: "not_found" };

  const said = spokenWord(description, word.text);
  if (said) return { status: "named", said };

  const config = await deps.settings.getWordExplainConfig();
  const used = await deps.translationRequests.countRequestsInWindow(user.id, "[wordExplain]", getDailyWindowStart());
  if (used >= wordExplainLimit(user, config)) {
    log("limit.reached", { userId: user.id, reason: "word_explain", channel: "web" });
    return { status: "limit", resetAt: getDailyWindowReset() };
  }

  const levels = await deps.users.getLanguageLevels(user.id);
  const question = {
    word,
    description,
    languageCode: language,
    level: levels.find((l) => l.languageCode === language)?.proficiencyLevel ?? DEFAULT_LEVEL,
    interfaceLang: settings.interfaceLang,
  };
  const call = {
    model: config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan)),
    userId: user.id,
  };
  const [guesses, review] = await Promise.all([
    askGuesses(deps.ai, question, call),
    askReview(deps.ai, question, call),
  ]);
  await recordAiUsage(deps, user.id, "wordExplain", 0, language);

  const right = [word.text, ...review.alsoCounts];
  const hit = guesses.find((guess) => right.some((answer) => sameWord(guess, answer)));
  // The guesser may land on a neighbour of the word ("focus" for "meticulously"): a fair description still passes.
  const understood = hit ?? (review.describesWord ? word.text : null);
  const status = !review.inAskedLanguage ? "other_language" : understood ? "guessed" : "missed";
  log("word_explain.completed", {
    status,
    byJudge: status === "guessed" && !hit,
    language,
    level: question.level,
    chars: description.length,
    ms: Date.now() - startedAt,
  });
  if (status === "other_language") return { status };
  return {
    status,
    guesses: understood ? [understood] : guesses,
    swaps: review.swaps,
    helpers: review.helpers,
    definition: review.definition,
  };
}
