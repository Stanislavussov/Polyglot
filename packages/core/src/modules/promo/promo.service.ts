import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { FeatureAccessPort } from "../../ports/feature-access.port.js";
import type { ProductEventRepository } from "../../ports/product-event.repository.js";
import type { FeatureGrant, PromoRefusal, PromoRepository } from "../../ports/promo.repository.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { AudienceGroup, SubscriptionPlan } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { purchasableLadder } from "../subscriptions/purchase.js";
import { addDays, isTrial } from "../subscriptions/trial.js";
import { closingFeatures, GRANT_ACTIVITY_DAYS, normalizePromoCode, refusePromoCode } from "./promo.js";

export interface PromoUser {
  id: number;
  audienceGroup: AudienceGroup;
  subscriptionPlan: SubscriptionPlan;
}

export interface PromoDeps {
  promo: PromoRepository;
  featureAccess: Pick<FeatureAccessPort, "listPlanFeatures">;
  subscriptions?: Pick<SubscriptionRepository, "findActiveByUser">;
}

/** `included`: the person already has all of it, so the code is left unspent for them. */
type Settled =
  | { status: "already"; features: string[]; expiresAt: Date | null }
  | { status: "included"; features: string[] }
  | { status: PromoRefusal };

export type PromoPreview = { status: "open"; features: string[]; days: number | null } | Settled;
export type PromoOutcome = { status: "granted"; features: string[]; expiresAt: Date | null } | Settled;

const opened = <S extends string>(status: S, grant: FeatureGrant) => ({
  status,
  features: grant.features,
  expiresAt: grant.expiresAt,
});

async function hasItAnyway(deps: PromoDeps, user: PromoUser, features: string[]): Promise<boolean> {
  if (isUnlimitedRole(user.audienceGroup)) return true;
  const inPlan = await deps.featureAccess.listPlanFeatures(user.subscriptionPlan);
  if (!features.every((feature) => inPlan.has(feature))) return false;
  // The free first week holds everything for a few days; a gift of two months is worth more than that.
  const active = await deps.subscriptions?.findActiveByUser(user.id);
  return !active || !isTrial(active);
}

/** What the code would do for this person, changing nothing. */
export async function previewPromo(
  deps: PromoDeps,
  user: PromoUser,
  raw: string,
  now: Date = new Date(),
): Promise<PromoPreview> {
  const code = normalizePromoCode(raw);
  if (!code) return { status: "unknown" };
  const [promo, grant] = await Promise.all([deps.promo.findCode(code), deps.promo.findGrantByCode(user.id, code)]);
  // Before the refusals: a code that has run out since still explains what this person got from it.
  if (grant) return opened("already", grant);
  const refusal = refusePromoCode(promo, now);
  if (refusal || !promo) return { status: refusal ?? "unknown" };
  if (await hasItAnyway(deps, user, promo.features)) return { status: "included", features: promo.features };
  return { status: "open", features: promo.features, days: promo.days };
}

export async function activatePromo(
  deps: PromoDeps,
  user: PromoUser,
  raw: string,
  surface: "web" | "bot",
  now: Date = new Date(),
): Promise<PromoOutcome> {
  const settle = async (): Promise<PromoOutcome> => {
    const preview = await previewPromo(deps, user, raw, now);
    if (preview.status !== "open") return preview;
    const result = await deps.promo.activate(user.id, normalizePromoCode(raw) ?? "", now);
    return "grant" in result ? opened(result.status, result.grant) : result;
  };
  const outcome = await settle();
  defaultLogEvent("promo.activation", { userId: user.id, status: outcome.status, surface });
  return outcome;
}

export interface EndingGrant {
  features: string[];
  uses: number;
  expiresAt: Date;
  /** The cheapest plan on sale that has all of it; null when none does. */
  planLabel: string | null;
}

/** The facts an ending is judged and worded by, shared by the bot's message and the website's line. */
export async function describeEnding(
  deps: {
    promo: Pick<PromoRepository, "listOpenGrants">;
    featureAccess: Pick<FeatureAccessPort, "listPlanFeatures">;
    settings: Pick<SettingsPort, "getPlanLimits">;
    productEvents: Pick<ProductEventRepository, "countForUser">;
  },
  user: PromoUser,
  grant: FeatureGrant & { expiresAt: Date },
  now: Date,
): Promise<EndingGrant> {
  const planFeatures = await deps.featureAccess.listPlanFeatures(user.subscriptionPlan);
  const features = isUnlimitedRole(user.audienceGroup)
    ? []
    : closingFeatures(grant, planFeatures, await deps.promo.listOpenGrants(user.id, now));
  if (features.length === 0) return { features, uses: 0, expiresAt: grant.expiresAt, planLabel: null };

  const since = new Date(Math.max(grant.grantedAt.getTime(), addDays(now, -GRANT_ACTIVITY_DAYS).getTime()));
  const [uses, catalog] = await Promise.all([
    deps.productEvents.countForUser(user.id, "feature.used", features, since),
    deps.settings.getPlanLimits(),
  ]);
  let planLabel: string | null = null;
  for (const plan of purchasableLadder(catalog)) {
    const sold = await deps.featureAccess.listPlanFeatures(plan.name);
    if (features.every((feature) => sold.has(feature))) {
      planLabel = plan.label;
      break;
    }
  }
  return { features, uses, expiresAt: grant.expiresAt, planLabel };
}
