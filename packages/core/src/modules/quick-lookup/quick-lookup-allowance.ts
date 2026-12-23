import type { QuickLookupConfig } from "../../ports/settings.port.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import type { QuotaPorts, QuotaSubject } from "../entitlements/quota.js";
import { getDailyWindowReset, getDailyWindowStart } from "../rate-limit/rate-limit.service.js";
import { QUICK_LOOKUP_DAILY_CEILING } from "./quick-lookup-config.js";

/** How many AI answers this learner may get per day. A plan missing from the table gets 0, as for talk minutes. */
export function quickLookupLimit(user: QuotaSubject, config: Pick<QuickLookupConfig, "dailyByPlan">): number {
  if (isUnlimitedRole(user.audienceGroup)) return QUICK_LOOKUP_DAILY_CEILING;
  const limit = config.dailyByPlan[user.subscriptionPlan];
  if (limit === null) return QUICK_LOOKUP_DAILY_CEILING;
  return typeof limit === "number" && limit > 0 ? Math.min(limit, QUICK_LOOKUP_DAILY_CEILING) : 0;
}

/** Null while an AI answer is left today. Translations and sections draw on the same number. */
export async function spentAllowance(
  translationRequests: Pick<QuotaPorts["translationRequests"], "countRequestsInWindow">,
  user: QuotaSubject,
  config: Pick<QuickLookupConfig, "dailyByPlan">,
): Promise<{ status: "limit"; limit: number; resetAt: Date } | null> {
  const limit = quickLookupLimit(user, config);
  const used = await translationRequests.countRequestsInWindow(user.id, "[quickLookup]", getDailyWindowStart());
  return used >= limit ? { status: "limit", limit, resetAt: getDailyWindowReset() } : null;
}
