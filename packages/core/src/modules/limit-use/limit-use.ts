import type { ServiceContainer } from "../../ports/container.js";
import type { FeatureAccessPort } from "../../ports/feature-access.port.js";
import { checkConversationMinutes, monthStartUtc } from "../conversation/minutes.js";
import { isUnlimitedRole, PLAN_FEATURES, resolveEntitlements } from "../entitlements/entitlements.js";
import { learnerDay } from "../entitlements/learner-day.js";
import { isGroupedFeatureId } from "../entitlements/paid-features.js";
import {
  type AiCallType,
  buildQuotaPorts,
  grammarCheckDailyLimit,
  ledgerTag,
  mentorDailyLimit,
  type QuotaSubject,
  resolvePlanLimit,
  translationMonth,
} from "../entitlements/quota.js";
import { checkLessonAllowance } from "../lesson/lesson-rules.js";
import { memeTalkLimit } from "../meme-talk/service.js";
import { photoTranslateLimit } from "../photo-translate/photo-translate.service.js";
import { photoWordsLimit } from "../photo-words/photo-words.service.js";
import type { ProductFeature } from "../product-features/features.js";
import { extensionLimit } from "../quick-lookup/quick-lookup-allowance.js";
import { resolveDailyCeiling } from "../rate-limit/daily-ceiling.js";
import { countVideos } from "../video-vocabulary/video-flow.js";
import { wordExplainLimit } from "../word-explain/service.js";

/** One counter of a person: what they have spent and where it stops. */
export interface LimitUse {
  /** `translation` = the month's credits: translations are refused by them, but other AI calls draw on them too. `credits` = the day's. */
  id: ProductFeature | "credits";
  /** In minutes for `talk`, in uses for the rest. */
  used: number;
  /** null = no limit. */
  limit: number | null;
  /** False when neither the role, the plan nor anything opened personally gives it. */
  included: boolean;
  per: "day" | "month" | "lifetime";
}

export interface LimitUseDeps
  extends Pick<
    ServiceContainer,
    | "settings"
    | "userRepository"
    | "translationRequestRepository"
    | "subscriptionRepository"
    | "videoVocabularyRepository"
    | "conversationRepository"
    | "promoRepository"
  > {
  featureAccess: Pick<FeatureAccessPort, "listFeatures">;
}

/** Sold by a key or opened to a group: a number alone does not give it. */
const needsKey = (id: string) => isGroupedFeatureId(id) || PLAN_FEATURES.includes(id);

/**
 * Every counter of one person as it stands now. The numbers and windows come from the functions the product refuses by,
 * so what the admin panel shows is what the person meets.
 */
export async function readLimitUse(deps: LimitUseDeps, user: QuotaSubject, now = new Date()): Promise<LimitUse[]> {
  const ports = buildQuotaPorts(deps);
  const { settings, translationRequests } = ports;
  const [day, month, features, grants, planLimit] = await Promise.all([
    deps.userRepository.getSettings(user.id).then((own) => learnerDay(own, now)),
    translationMonth(ports, user),
    deps.featureAccess.listFeatures(user),
    deps.promoRepository.listOpenGrants(user.id, now),
    resolvePlanLimit(settings, user.subscriptionPlan),
  ]);
  const { video } = resolveEntitlements({
    audienceGroup: user.audienceGroup,
    plan: user.subscriptionPlan,
    planConfig: planLimit,
    planFeatures: [],
  });
  const internal = isUnlimitedRole(user.audienceGroup);

  const counter = async (
    id: LimitUse["id"],
    per: LimitUse["per"],
    limit: number | null | Promise<number | null>,
    used: Promise<number>,
  ): Promise<LimitUse> => {
    const most = await limit;
    return {
      id,
      used: await used,
      limit: most,
      included: most !== 0 && (!needsKey(id) || features.has(id)),
      per,
    };
  };
  const today = (callType: AiCallType) =>
    translationRequests.countRequestsInWindow(user.id, ledgerTag(callType), day.start);
  const conversation = await settings.getConversationConfig();
  const minutes = checkConversationMinutes(user, conversation, 0);

  return Promise.all([
    counter("translation", "month", month.limit, translationRequests.getUserCreditsInWindow(user.id, month.start)),
    counter(
      "credits",
      "day",
      Math.min(
        internal ? Number.POSITIVE_INFINITY : (planLimit.translationLimit ?? Number.POSITIVE_INFINITY),
        resolveDailyCeiling(internal ? null : planLimit.dailyCreditCeiling),
      ),
      translationRequests.getUserCreditsInWindow(user.id, day.start),
    ),
    counter("mentor", "day", mentorDailyLimit(settings, user), today("mentor")),
    counter("grammar", "day", grammarCheckDailyLimit(settings, user), today("grammarCheck")),
    counter(
      "extension",
      "day",
      settings.getQuickLookupConfig().then((config) => extensionLimit(user, config, grants)),
      today("quickLookup"),
    ),
    counter(
      "photo",
      "day",
      settings.getPhotoWordsConfig().then((config) => photoWordsLimit(user, config)),
      today("photoWords"),
    ),
    counter(
      "photoTranslate",
      "day",
      settings.getPhotoTranslateConfig().then((config) => photoTranslateLimit(user, config)),
      today("photoTranslate"),
    ),
    counter(
      "explain",
      "day",
      settings.getWordExplainConfig().then((config) => wordExplainLimit(user, config)),
      today("wordExplain"),
    ),
    counter(
      "memes",
      "day",
      settings.getMemeTalkConfig().then((config) => memeTalkLimit(user, config)),
      today("memeTalk"),
    ),
    counter(
      "videos",
      video.window === "lifetime" ? "lifetime" : "month",
      video.window === "none" ? 0 : video.limit,
      countVideos(deps, user.id, video.window),
    ),
    counter(
      "talk",
      "month",
      minutes.ok ? minutes.remainingSec && minutes.remainingSec / 60 : 0,
      deps.conversationRepository
        .speechSecondsSince(user.id, monthStartUtc(now), "talk")
        .then((seconds) => Math.ceil(seconds / 60)),
    ),
    counter(
      "lesson",
      "month",
      checkLessonAllowance(user, conversation, 0).limit,
      deps.conversationRepository.lessonsRecordedSince(user.id, monthStartUtc(now)),
    ),
  ]);
}
