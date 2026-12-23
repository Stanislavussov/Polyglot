import { logEvent as defaultLogEvent, errorFields } from "../../observability/events.js";
import type { AIPort } from "../../ports/ai.port.js";
import type { LanguageCachePort } from "../../ports/language-cache.port.js";
import type { QuickTranslationEntry, QuickTranslationRepository } from "../../ports/quick-translation.repository.js";
import type { QuickLookupConfig } from "../../ports/settings.port.js";
import type { UserRepository } from "../../ports/user.repository.js";
import type { VocabularyRepository } from "../../ports/vocabulary.repository.js";
import { resolveDefaultAIModel } from "../../shared/ai-model.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { type QuotaPorts, type QuotaSubject, recordAiUsage } from "../entitlements/quota.js";
import { isSupportedLanguage } from "../i18n/language-registry.js";
import { classifyInput } from "../input-analysis/input-analyzer.js";
import { getDailyWindowReset, getDailyWindowStart } from "../rate-limit/rate-limit.service.js";
import { type TranslateInputValidationReason, validateTranslatableText } from "../translate-flow/validate-input.js";
import { guessLookupLanguage, possibleLookupLanguages, quickLookupTargets } from "./lookup-languages.js";
import { askQuickLookup, MAX_SYNONYMS } from "./quick-lookup.prompt.js";
import { MAX_QUICK_LOOKUP_LENGTH, QUICK_LOOKUP_DAILY_CEILING } from "./quick-lookup-config.js";

export interface QuickLookupRequest {
  user: QuotaSubject;
  text: string;
  /** The `lang` of the page around the word; a hint, never trusted. */
  pageLang?: string;
  /** Where it was asked; for the event log. */
  channel?: "extension" | "web";
}

export interface QuickLookupDeps {
  settings: QuotaPorts["settings"];
  translationRequests: QuotaPorts["translationRequests"];
  users: Pick<UserRepository, "getSettings">;
  vocabulary: Pick<VocabularyRepository, "findByOriginalAndSource">;
  languageCache: Pick<LanguageCachePort, "getLang" | "getAllLangs">;
  quickTranslations: QuickTranslationRepository;
  ai: Pick<AIPort, "generateObject">;
  logEvent?: typeof defaultLogEvent;
}

export type QuickLookupOutcome =
  | {
      status: "done";
      text: string;
      sourceLang: string;
      translations: QuickTranslationEntry[];
      /** The learner's own entry for this word, when they keep one. */
      savedEntryId: number | null;
      /** False for a language the dictionary cannot hold. */
      canSave: boolean;
    }
  | { status: "rejected"; reason: TranslateInputValidationReason | "sentence" }
  | { status: "no_languages" }
  | { status: "unknown_word" }
  | { status: "limit"; limit: number; resetAt: Date };

/** The selection as a word: a double-click also grabs the quote, the comma or the line break. */
export function cleanSelection(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}\p{Extended_Pictographic}]+|[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}]+$/gu, "");
}

/** How many AI answers this learner may get per day. A plan missing from the table gets 0, as for talk minutes. */
export function quickLookupLimit(user: QuotaSubject, config: Pick<QuickLookupConfig, "dailyByPlan">): number {
  if (isUnlimitedRole(user.audienceGroup)) return QUICK_LOOKUP_DAILY_CEILING;
  const limit = config.dailyByPlan[user.subscriptionPlan];
  if (limit === null) return QUICK_LOOKUP_DAILY_CEILING;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, QUICK_LOOKUP_DAILY_CEILING) : 0;
}

/**
 * The extension's first step: a word into one short translation. The learner's own dictionary
 * answers first, then what another learner already asked, and only then one small AI call.
 */
export async function runQuickLookup(request: QuickLookupRequest, deps: QuickLookupDeps): Promise<QuickLookupOutcome> {
  const log = deps.logEvent ?? defaultLogEvent;
  const startedAt = Date.now();
  const { user } = request;

  const text = cleanSelection(request.text);
  const validation = validateTranslatableText(text);
  if (!validation.valid) return { status: "rejected", reason: validation.reason ?? "empty" };
  if (text.length > MAX_QUICK_LOOKUP_LENGTH || classifyInput(text).type === "sentence") {
    return { status: "rejected", reason: "sentence" };
  }

  const settings = await deps.users.getSettings(user.id);
  const nativeLang = settings?.nativeLang ?? "en";
  const learningLangs = (settings?.learningLangs ?? []).filter((code) => code !== nativeLang);
  if (learningLangs.length === 0) return { status: "no_languages" };

  const done = (
    origin: "dictionary" | "shared" | "ai",
    sourceLang: string,
    translations: QuickTranslationEntry[],
    savedEntryId: number | null,
  ): QuickLookupOutcome => {
    log("quick_lookup.completed", {
      origin,
      sourceLang,
      targetLangs: translations.map((entry) => entry.lang),
      ms: Date.now() - startedAt,
    });
    return {
      status: "done",
      text,
      sourceLang,
      translations,
      savedEntryId,
      canSave: isSupportedLanguage(sourceLang),
    };
  };

  /** Without the AI: the learner's own entry, else the shared answers, when they cover every language asked. */
  const known = async (sourceLang: string, targetLangs: readonly string[]) => {
    const own = await ownEntry(deps, user.id, text, sourceLang);
    const covered = (entries: readonly QuickTranslationEntry[]) =>
      targetLangs.flatMap((lang) => entries.find((entry) => entry.lang === lang) ?? []);
    const fromOwn = covered(own?.translations ?? []);
    if (fromOwn.length === targetLangs.length) {
      return { savedEntryId: own?.id ?? null, origin: "dictionary" as const, translations: fromOwn };
    }
    const shared = covered(await deps.quickTranslations.find(text, sourceLang, targetLangs));
    return {
      savedEntryId: own?.id ?? null,
      origin: "shared" as const,
      translations: shared.length === targetLangs.length ? shared : null,
    };
  };

  const config = await deps.settings.getQuickLookupConfig();
  const limit = quickLookupLimit(user, config);
  let guess = guessLookupLanguage(text, request.pageLang, nativeLang, learningLangs);

  const possible = possibleLookupLanguages(text, nativeLang, learningLangs);
  if (!guess) {
    // The text field of the toolbar window gives no hint, and a short word none of its own.
    for (const lang of possible) {
      const ready = await known(lang, quickLookupTargets(lang, nativeLang, learningLangs));
      if (ready.translations) return done(ready.origin, lang, ready.translations, ready.savedEntryId);
    }
  }

  // Twice at most: the second round is for a word that turned out to be in the learner's own
  // language, whose translations are different ones from those the first round asked for.
  for (let round = 0; round < 2; round++) {
    // An unrecognised word is taken as a foreign one: that is what people look up.
    const targetLangs = guess ? quickLookupTargets(guess, nativeLang, learningLangs) : [nativeLang];
    const ready = guess ? await known(guess, targetLangs) : null;
    if (guess && ready?.translations) return done(ready.origin, guess, ready.translations, ready.savedEntryId);

    const used = await deps.translationRequests.countRequestsInWindow(user.id, "[quickLookup]", getDailyWindowStart());
    if (used >= limit) {
      log("limit.reached", { userId: user.id, reason: "quick_lookup", channel: request.channel ?? "extension" });
      return { status: "limit", limit, resetAt: getDailyWindowReset() };
    }
    const model = config.modelId || (await resolveDefaultAIModel(deps.settings, user.subscriptionPlan));
    const reply = await askQuickLookup(deps.ai, { text, guess, possible, targetLangs, model, userId: user.id });
    await recordAiUsage(deps, user.id, "quickLookup", 0, reply?.sourceLang ?? guess ?? null, targetLangs);
    if (!reply) return { status: "unknown_word" };

    const wanted = quickLookupTargets(reply.sourceLang, nativeLang, learningLangs);
    if (wanted.join() !== targetLangs.join()) {
      if (round === 1) return { status: "unknown_word" };
      guess = reply.sourceLang;
      continue;
    }

    // A failed write costs the next reader one AI call, never this reader their answer.
    await deps.quickTranslations.save(text, reply.sourceLang, reply.entries).catch((err: unknown) => {
      log("quick_lookup.share_failed", errorFields(err), "warn");
    });
    const own =
      reply.sourceLang === guess ? ready?.savedEntryId : (await ownEntry(deps, user.id, text, reply.sourceLang))?.id;
    return done("ai", reply.sourceLang, reply.entries, own ?? null);
  }
  return { status: "unknown_word" };
}

async function ownEntry(
  deps: Pick<QuickLookupDeps, "vocabulary" | "languageCache">,
  userId: number,
  text: string,
  sourceLang: string,
): Promise<{ id: number; translations: QuickTranslationEntry[] } | null> {
  const language = deps.languageCache.getLang(sourceLang);
  if (!language) return null;
  const entry = await deps.vocabulary.findByOriginalAndSource(userId, text, language.id);
  if (!entry) return null;
  const languages = deps.languageCache.getAllLangs();
  return {
    id: entry.id,
    translations: entry.translations.flatMap(({ targetLangId, text: translated, details }) => {
      const code = languages.find((candidate) => candidate.id === targetLangId)?.code;
      const synonyms = (details?.synonyms ?? []).slice(0, MAX_SYNONYMS).map((synonym) => synonym.text);
      return code ? [{ lang: code, text: translated, synonyms }] : [];
    }),
  };
}
