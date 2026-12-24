import type { FeatureGrant, PromoRepository } from "../../ports/promo.repository.js";
import type { QuickLookupConfig } from "../../ports/settings.port.js";
import { FEATURE_KEYS, isUnlimitedRole } from "../entitlements/entitlements.js";
import type { QuotaPorts, QuotaSubject } from "../entitlements/quota.js";
import { getDailyWindowReset, getDailyWindowStart } from "../rate-limit/rate-limit.service.js";
import { EXTENSION_GRANT_DAILY, QUICK_LOOKUP_DAILY_CEILING } from "./quick-lookup-config.js";

/** How many AI answers this learner may get per day. A plan missing from the table gets 0, as for talk minutes. */
export function quickLookupLimit(user: QuotaSubject, config: Pick<QuickLookupConfig, "dailyByPlan">): number {
  if (isUnlimitedRole(user.audienceGroup)) return QUICK_LOOKUP_DAILY_CEILING;
  const limit = config.dailyByPlan[user.subscriptionPlan];
  if (limit === null) return QUICK_LOOKUP_DAILY_CEILING;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, QUICK_LOOKUP_DAILY_CEILING) : 0;
}

/** What was opened for this person: the largest number wins, as the plan's does; nothing is added together. */
function openedLimit(grants: readonly Pick<FeatureGrant, "features" | "limits">[]): number {
  const numbers = grants
    .filter(({ features }) => features.includes(FEATURE_KEYS.extension))
    // A gift is never unlimited by omission.
    .map(({ limits }) => limits?.[FEATURE_KEYS.extension]?.count ?? EXTENSION_GRANT_DAILY);
  return Math.min(Math.max(0, ...numbers), QUICK_LOOKUP_DAILY_CEILING);
}

/**
 * Null while an AI answer is left today. Translations and sections draw on the same number.
 * With `opened`, whoever had the extension opened for them goes on to that number when it is the larger one;
 * it is asked once the plan's own number has run out, so an ordinary lookup costs no extra read.
 */
export async function spentAllowance(
  translationRequests: Pick<QuotaPorts["translationRequests"], "countRequestsInWindow">,
  user: QuotaSubject,
  config: Pick<QuickLookupConfig, "dailyByPlan">,
  opened?: Pick<PromoRepository, "listOpenGrants">,
): Promise<{ status: "limit"; limit: number; resetAt: Date } | null> {
  const inPlan = quickLookupLimit(user, config);
  const used = await translationRequests.countRequestsInWindow(user.id, "[quickLookup]", getDailyWindowStart());
  if (used < inPlan) return null;
  const grants = opened && inPlan < QUICK_LOOKUP_DAILY_CEILING ? await opened.listOpenGrants(user.id, new Date()) : [];
  const limit = Math.max(inPlan, openedLimit(grants));
  return used < limit ? null : { status: "limit", limit, resetAt: getDailyWindowReset() };
}
