import type { PlanLimitConfig, SettingsPort } from "../../ports/settings.port.js";
import type { SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { TranslationRequestRepository } from "../../ports/translation-request.repository.js";
import type { AudienceGroup, SubscriptionPlan, UserRepository } from "../../ports/user.repository.js";
import { evaluateDailyCeiling } from "../rate-limit/daily-ceiling.js";
import {
  evaluatePlanRateLimit,
  getMonthlyWindowReset,
  getMonthlyWindowStart,
} from "../rate-limit/rate-limit.service.js";
import { resolveMeteredWindowStart } from "../subscriptions/trial.js";
import { isUnlimitedRole, resolveEntitlements } from "./entitlements.js";
import { learnerDay } from "./learner-day.js";

/**
 * Credit weight per paid AI call type (Fable T16). Every paid AI call goes
 * through the same meter; a heavier call (a full mentor turn, phrase extraction
 * over a long video transcript) costs more than a single-word translation.
 */
export const AI_CALL_WEIGHTS = {
  translate: 1,
  mentor: 2,
  dictionaryTranslate: 1,
  video: 5,
  // A capped article body is a fraction of a long transcript's input.
  article: 3,
  wordPick: 3,
  etymology: 1,
  grammarCheck: 2,
  // A check the service refused as outside the user's languages. Same cost as a
  // check, but its own ledger tag: the daily allowance counts "[grammarCheck]" rows
  // only, so a mistaken language spends credits, never one of the day's checks.
  grammarCheckOutOfSet: 2,
  expression: 1,
  // The extension's quick translation has an allowance of its own, counted by rows. Zero credits:
  // otherwise an evening of reading would use up the month's normal translations.
  quickLookup: 0,
  // Words from a photo: an allowance of its own, as above.
  photoWords: 0,
  // A translated photo: an allowance of its own, as above.
  photoTranslate: 0,
  // A description in "Explain it to the monster": an allowance of its own, as above.
  wordExplain: 0,
  // A description of a meme: an allowance of its own, as above.
  memeTalk: 0,
  // A video's title in the learner's language: a daily ceiling of its own, and most answers come from the shared copy.
  videoTitle: 0,
} as const;

export type AiCallType = keyof typeof AI_CALL_WEIGHTS;

/** What a call is written under in the ledger, and what an allowance of its own is counted by. */
export const ledgerTag = (callType: AiCallType): string => `[${callType}]`;

export interface QuotaPorts {
  settings: SettingsPort;
  translationRequests: Pick<
    TranslationRequestRepository,
    "getUserCreditsInWindow" | "logTranslationRequest" | "countRequestsInWindow"
  >;
  /** Whose midnight ends the day. */
  users: Pick<UserRepository, "getSettings">;
  subscriptions?: Pick<SubscriptionRepository, "findUnbilledEnd">;
}

/** The container slice a channel holds; both the bot and the web app meter through this one assembly. */
export interface QuotaServices {
  settings: SettingsPort;
  translationRequestRepository: QuotaPorts["translationRequests"];
  userRepository: QuotaPorts["users"];
  subscriptionRepository?: QuotaPorts["subscriptions"];
}

export function buildQuotaPorts(services: QuotaServices): QuotaPorts {
  return {
    settings: services.settings,
    translationRequests: services.translationRequestRepository,
    users: services.userRepository,
    ...(services.subscriptionRepository ? { subscriptions: services.subscriptionRepository } : {}),
  };
}

/**
 * How many a day a plan gives of something counted by rows. null in the table = only the ceiling, which nobody
 * passes: it stops a looping client. A plan missing from the table gets 0.
 */
export function dailyAllowance(
  user: Pick<QuotaSubject, "audienceGroup" | "subscriptionPlan">,
  byPlan: Record<string, number | null>,
  ceiling: number,
): number {
  if (isUnlimitedRole(user.audienceGroup)) return ceiling;
  const limit = byPlan[user.subscriptionPlan];
  if (limit === null) return ceiling;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, ceiling) : 0;
}

export interface QuotaSubject {
  id: number;
  audienceGroup: AudienceGroup;
  subscriptionPlan: SubscriptionPlan;
}

/**
 * `plan` = the plan's own allowance ran out (an upgrade helps);
 * `daily_ceiling` = the ops guard nobody is exempt from (an upgrade does not help).
 */
export type QuotaDecision =
  | { ok: true; creditCost: number }
  | { ok: false; reason: "plan" | "daily_ceiling"; resetAt: Date; ceiling?: number; usedCredits?: number };

/**
 * Resolves a user's plan limit from the single DB-backed settings source
 * (Fable T21/A7). `getPlanLimit` returns `null` only when the plan name is absent
 * from both the DB and the service's fallback table; then the configured default
 * plan applies (never a hardcoded table).
 */
export async function resolvePlanLimit(settings: SettingsPort, plan: SubscriptionPlan): Promise<PlanLimitConfig> {
  const direct = await settings.getPlanLimit(plan);
  if (direct) return direct;

  const all = await settings.getPlanLimits();
  const fallback = all.find((p) => p.isDefault) ?? all[0];
  if (!fallback) {
    throw new Error("No plan limits configured (settings source returned an empty plan table)");
  }
  return fallback;
}

function ceilingDecision(
  usedCredits: number,
  requestedCredits: number,
  planCeiling: number | null | undefined,
  resetAt: Date,
): QuotaDecision {
  const status = evaluateDailyCeiling(usedCredits, requestedCredits, planCeiling);
  if (status.allowed) return { ok: true, creditCost: requestedCredits };
  return {
    ok: false,
    reason: "daily_ceiling",
    resetAt,
    ceiling: status.ceiling,
    usedCredits: status.usedCredits,
  };
}

const today = async (ports: Pick<QuotaPorts, "users">, user: Pick<QuotaSubject, "id">) =>
  learnerDay(await ports.users.getSettings(user.id));

/**
 * The daily credit meter for every paid AI call except translate. An internal
 * role bypasses the plan limit but never the safety ceiling, and is billed at the
 * bare call weight (no plan read means no per-request cost is known).
 */
export async function checkAiQuota(
  ports: QuotaPorts,
  user: QuotaSubject,
  callType: AiCallType,
): Promise<QuotaDecision> {
  const weight = AI_CALL_WEIGHTS[callType];
  const internal = isUnlimitedRole(user.audienceGroup);
  const day = await today(ports, user);
  const usedCredits = await ports.translationRequests.getUserCreditsInWindow(user.id, day.start);
  const planLimit = internal ? null : await resolvePlanLimit(ports.settings, user.subscriptionPlan);
  const requestedCredits = planLimit ? planLimit.creditCost * weight : weight;

  if (planLimit) {
    const status = evaluatePlanRateLimit(
      { plan: planLimit.name, label: planLimit.label, creditsPerDay: planLimit.translationLimit },
      usedCredits,
      requestedCredits,
      day.end,
    );
    if (!status.allowed) return { ok: false, reason: "plan", resetAt: status.resetsAt };
  }

  // Ordered last on purpose: a metered plan that ran out meets its own limit
  // (and the upgrade offer) first; this is the ops guard.
  return ceilingDecision(usedCredits, requestedCredits, planLimit?.dailyCreditCeiling, day.end);
}

/** The month's translations: how many (null = no limit) and since when they are counted. */
export async function translationMonth(
  ports: Pick<QuotaPorts, "settings" | "subscriptions">,
  user: QuotaSubject,
): Promise<{ limit: number | null; start: Date; end: Date }> {
  const { translationsPerMonth: limit } = resolveEntitlements({
    audienceGroup: user.audienceGroup,
    plan: user.subscriptionPlan,
    planConfig: await ports.settings.getPlanLimit(user.subscriptionPlan),
    planFeatures: [],
  });
  const unmeteredUntil = limit === null ? null : await ports.subscriptions?.findUnbilledEnd(user.id);
  return {
    limit,
    start: resolveMeteredWindowStart(getMonthlyWindowStart(), unmeteredUntil),
    end: getMonthlyWindowReset(),
  };
}

/**
 * The translate gate: a monthly (calendar-UTC) allowance rebased on a trial that
 * ended this month, then the daily safety ceiling. Unlimited plans and internal
 * roles skip the monthly window but never the ceiling — they are exactly the
 * accounts nothing else bounds.
 */
export async function checkTranslationQuota(ports: QuotaPorts, user: QuotaSubject): Promise<QuotaDecision> {
  const creditCost = 1;
  const { limit, start, end } = await translationMonth(ports, user);
  if (limit !== null) {
    const usedCredits = await ports.translationRequests.getUserCreditsInWindow(user.id, start);
    if (usedCredits + creditCost > limit) return { ok: false, reason: "plan", resetAt: end };
  }

  return checkDailyCeiling(ports, user, creditCost);
}

/** The ceiling alone, for a caller that ran its own plan gate. */
export async function checkDailyCeiling(
  ports: QuotaPorts,
  user: QuotaSubject,
  requestedCredits: number,
): Promise<QuotaDecision> {
  const day = await today(ports, user);
  const usedCredits = await ports.translationRequests.getUserCreditsInWindow(user.id, day.start);
  const planConfig = isUnlimitedRole(user.audienceGroup)
    ? null
    : await resolvePlanLimit(ports.settings, user.subscriptionPlan);
  return ceilingDecision(usedCredits, requestedCredits, planConfig?.dailyCreditCeiling, day.end);
}

function smallestMentorAllowance(plans: readonly PlanLimitConfig[]): number {
  const sold = plans.flatMap(({ isActive, mentorDailyLimit }) =>
    isActive && mentorDailyLimit ? [mentorDailyLimit] : [],
  );
  return sold.length > 0 ? Math.min(...sold) : 0;
}

/** Mentor turns a day; null = no cap. */
export async function mentorDailyLimit(settings: SettingsPort, user: QuotaSubject): Promise<number | null> {
  if (isUnlimitedRole(user.audienceGroup)) return null;
  // `?? null`: a legacy fallback table predating the column reads as "no cap",
  // never as "cap of undefined" (which would refuse every turn).
  const own = (await resolvePlanLimit(settings, user.subscriptionPlan)).mentorDailyLimit ?? null;
  // 0 means the plan is sold without the mentor. Every caller has checked the feature first, so whoever
  // gets here had it opened personally: they get the allowance of the plans that do include it.
  return own === 0 ? smallestMentorAllowance(await settings.getPlanLimits()) : own;
}

/**
 * Per-plan cap on mentor turns per day, on top of the credit meter: the mentor
 * model is priced above the translate default, so the unmetered Plus plan still
 * needs a ceiling on the expensive calls while Pro sells them unlimited. Turns are
 * counted from the ledger's "[mentor]" rows, so a refused or failed turn (never
 * recorded) does not burn the allowance.
 */
export async function checkMentorDailyQuota(
  ports: QuotaPorts,
  user: QuotaSubject,
): Promise<{ ok: true } | { ok: false; limit: number }> {
  const limit = await mentorDailyLimit(ports.settings, user);
  if (limit === null) return { ok: true };
  const { start } = await today(ports, user);
  const used = await ports.translationRequests.countRequestsInWindow(user.id, ledgerTag("mentor"), start);
  return used < limit ? { ok: true } : { ok: false, limit };
}

/** Grammar checks a day; null = no cap, 0 = the plan goes without. */
export async function grammarCheckDailyLimit(settings: SettingsPort, user: QuotaSubject): Promise<number | null> {
  if (isUnlimitedRole(user.audienceGroup)) return null;
  const limit = (await resolvePlanLimit(settings, user.subscriptionPlan)).grammarCheckDailyLimit;
  // A negative value is the column's "never configured" sentinel, which the deploy
  // backfills before the bot starts; should one slip through, refusing is the cheap
  // mistake — reading it as a number would never refuse anyone.
  return limit === null ? null : Math.max(0, limit);
}

/**
 * Per-plan cap on grammar checks per day — the only gate the check has: every
 * tier includes it, so the limit stands in for a feature key and `0` is how a plan
 * goes without (`limit: 0` in the refusal). Counted from the ledger's
 * "[grammarCheck]" rows, so a failed check (never recorded) does not burn the allowance.
 */
export async function checkGrammarCheckDailyQuota(
  ports: QuotaPorts,
  user: QuotaSubject,
): Promise<{ ok: true } | { ok: false; limit: number }> {
  const limit = await grammarCheckDailyLimit(ports.settings, user);
  if (limit === null) return { ok: true };
  if (limit === 0) return { ok: false, limit };
  const { start } = await today(ports, user);
  const used = await ports.translationRequests.countRequestsInWindow(user.id, ledgerTag("grammarCheck"), start);
  return used < limit ? { ok: true } : { ok: false, limit };
}

/** Bills a paid AI call into the shared ledger, tagged by call type. */
export async function recordAiUsage(
  ports: Pick<QuotaPorts, "translationRequests">,
  userId: number,
  callType: AiCallType,
  creditCost: number,
  sourceLangCode: string | null = null,
  targetLangCodes: string[] = [],
): Promise<void> {
  await ports.translationRequests.logTranslationRequest(
    userId,
    ledgerTag(callType),
    sourceLangCode,
    targetLangCodes,
    creditCost,
  );
}
