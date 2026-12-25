import {
  type AiCallType,
  buildQuotaPorts,
  checkAiQuota,
  defaultFeatureAccess,
  errorFields,
  type FeatureKey,
  isSupported,
  logEvent,
  type SupportedLang,
  safeTimezone,
  type User,
  type UserLanguageSettings,
} from "@polyglot/core";
import type { FastifyReply } from "fastify";
import type { WebServices } from "../services.js";

/**
 * The learner's calendar. Most rows still hold the default UTC, which nobody chose: there the browser knows better, and
 * "in the morning" means their morning.
 */
export function learnerZone(stored: string | undefined, query: unknown): string {
  if (stored && stored !== "UTC") return safeTimezone(stored);
  const { tz } = (query ?? {}) as { tz?: unknown };
  return safeTimezone(typeof tz === "string" ? tz : stored);
}

export async function learnerSettings(
  services: WebServices,
  user: User,
): Promise<{ settings: UserLanguageSettings | null; lang: SupportedLang }> {
  const settings = await services.userRepository.getSettings(user.id);
  const iLang = settings?.interfaceLang ?? "en";
  return { settings, lang: isSupported(iLang) ? iLang : "en" };
}

/**
 * The shared credit meter, run before the paid call. Returns the cost to bill on
 * success; otherwise sends the 429 the client renders as the limit notice and
 * returns null (the route must then stop).
 */
export async function meterCredits(
  services: WebServices,
  user: User,
  reply: FastifyReply,
  callType: AiCallType,
): Promise<number | null> {
  const quota = await checkAiQuota(buildQuotaPorts(services), user, callType);
  if (quota.ok) return quota.creditCost;
  logEvent("limit.reached", { userId: user.id, reason: quota.reason, callType, channel: "web" });
  await reply.status(429).send({ code: "limit", reason: quota.reason, resetAt: quota.resetAt.toISOString() });
  return null;
}

export async function hasFeature(services: WebServices, user: User, feature: FeatureKey): Promise<boolean> {
  const access = services.featureAccess ?? defaultFeatureAccess;
  return (await access.checkFeatureAccess(user, feature)).hasAccess;
}

/** The bot counts every paid action it opens; the website and the extension count into the same journal. */
export function countFeatureUse(services: WebServices, user: User, feature: FeatureKey): void {
  services.productEventRepository
    .record({ userId: user.id, event: "feature.used", context: feature, plan: user.subscriptionPlan })
    .catch((err: unknown) => logEvent("product_event.record_failed", { feature, ...errorFields(err) }, "warn"));
}

export function featureLocked(reply: FastifyReply, feature: FeatureKey) {
  return reply.status(403).send({ code: "feature_locked", feature });
}
