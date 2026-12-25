import { logEvent as defaultLogEvent } from "../../observability/events.js";
import type { FeatureAccessPort } from "../../ports/feature-access.port.js";
import type { ProductEventRepository } from "../../ports/product-event.repository.js";
import type { FeatureGrant, GiftPlan, PromoCode, PromoRefusal, PromoRepository } from "../../ports/promo.repository.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { AudienceGroup, SubscriptionPlan } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";
import { purchasableLadder } from "../subscriptions/purchase.js";
import { addDays, isTrial } from "../subscriptions/trial.js";
import {
  closingFeatures,
  GRANT_ACTIVITY_DAYS,
  GRANTABLE_FEATURES,
  normalizePromoCode,
  planGiftStart,
  refusePromoCode,
} from "./promo.js";

const FREE_PLAN = "free";

export interface PromoUser {
  id: number;
  audienceGroup: AudienceGroup;
  subscriptionPlan: SubscriptionPlan;
}

export interface PromoDeps {
  promo: PromoRepository;
  featureAccess: Pick<FeatureAccessPort, "listPlanFeatures">;
  settings: Pick<SettingsPort, "getPlanLimits">;
  subscriptions?: Pick<SubscriptionRepository, "findActiveByUser">;
}

/** What a code or a grant opens. `plan` is the label of a whole plan, null when it opens single features. */
interface Opens {
  plan: string | null;
  features: string[];
}

/** `included`: the person already has all of it, so the code is left unspent for them. */
type Settled =
  | ({ status: "already"; expiresAt: Date | null } & Opens)
  | ({ status: "included" } & Opens)
  /** `plan`: the label of the plan they hold and keep; the code is left unspent. */
  | { status: "has_plan"; plan: string }
  | { status: PromoRefusal };

export type PromoPreview = ({ status: "open"; days: number | null } & Opens) | Settled;
export type PromoOutcome = ({ status: "granted"; expiresAt: Date | null } & Opens) | Settled;

async function planLabel(settings: PromoDeps["settings"], plan: SubscriptionPlan): Promise<string> {
  return (await settings.getPlanLimits()).find((row) => row.name === plan)?.label ?? plan;
}

const planExtras = async (featureAccess: PromoDeps["featureAccess"], plan: GiftPlan): Promise<string[]> => {
  const included = await featureAccess.listPlanFeatures(plan);
  return GRANTABLE_FEATURES.filter((feature) => included.has(feature));
};

async function opensOf(deps: PromoDeps, { plan, features }: Pick<PromoCode, "plan" | "features">): Promise<Opens> {
  if (!plan) return { plan: null, features };
  return { plan: await planLabel(deps.settings, plan), features: await planExtras(deps.featureAccess, plan) };
}

const opened = async <S extends string>(deps: PromoDeps, status: S, grant: FeatureGrant) => ({
  status,
  ...(await opensOf(deps, grant)),
  expiresAt: grant.expiresAt,
});

async function hasItAnyway(deps: PromoDeps, user: PromoUser, { plan, features }: PromoCode): Promise<boolean> {
  if (isUnlimitedRole(user.audienceGroup)) return true;
  if (plan) return false;
  const inPlan = await deps.featureAccess.listPlanFeatures(user.subscriptionPlan);
  if (!features.every((feature) => inPlan.has(feature))) return false;
  // The free first week holds everything for a few days; a gift of two months is worth more than that.
  const active = await deps.subscriptions?.findActiveByUser(user.id);
  return !active || !isTrial(active);
}

const keepsPlan = async (deps: PromoDeps, user: PromoUser) => ({
  status: "has_plan" as const,
  plan: await planLabel(deps.settings, user.subscriptionPlan),
});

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
  if (grant) return opened(deps, "already", grant);
  const refusal = refusePromoCode(promo, now);
  if (refusal || !promo) return { status: refusal ?? "unknown" };
  const opens = await opensOf(deps, promo);
  if (await hasItAnyway(deps, user, promo)) return { status: "included", ...opens };
  if (promo.plan) {
    const active = (await deps.subscriptions?.findActiveByUser(user.id)) ?? null;
    if (!planGiftStart({ plan: user.subscriptionPlan, active }, promo.plan, now)) return keepsPlan(deps, user);
  }
  return { status: "open", ...opens, days: promo.days };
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
    if (result.status === "has_plan") return keepsPlan(deps, user);
    return "grant" in result ? opened(deps, result.status, result.grant) : result;
  };
  const outcome = await settle();
  defaultLogEvent("promo.activation", { userId: user.id, status: outcome.status, surface });
  return outcome;
}

export interface EndingGrant {
  features: string[];
  uses: number;
  expiresAt: Date;
  /** The label of a given plan that ends; null when single features do. */
  plan: string | null;
  /** The cheapest plan on sale that has all of it; null when none does. */
  planLabel: string | null;
}

/** The facts an ending is judged and worded by, for the bot's message. */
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
  const { plan } = grant;
  const [openGrants, kept] = await Promise.all([
    deps.promo.listOpenGrants(user.id, now),
    // After a given plan comes Free, whatever the account says while it still runs.
    deps.featureAccess.listPlanFeatures(plan ? FREE_PLAN : user.subscriptionPlan),
  ]);
  const given = plan ? { ...grant, features: await planExtras(deps.featureAccess, plan) } : grant;
  // A given plan that was bought or replaced since is no longer among the open ones.
  const over = plan !== null && !openGrants.some(({ id }) => id === grant.id);
  const features = over || isUnlimitedRole(user.audienceGroup) ? [] : closingFeatures(given, kept, openGrants);
  if (features.length === 0) return { features, uses: 0, expiresAt: grant.expiresAt, plan: null, planLabel: null };

  const since = new Date(Math.max(grant.grantedAt.getTime(), addDays(now, -GRANT_ACTIVITY_DAYS).getTime()));
  const [uses, catalog] = await Promise.all([
    deps.productEvents.countForUser(user.id, "feature.used", features, since),
    deps.settings.getPlanLimits(),
  ]);
  const ladder = purchasableLadder(catalog);
  const ending = { features, uses, expiresAt: grant.expiresAt };
  if (plan) {
    const label = catalog.find((row) => row.name === plan)?.label ?? plan;
    return { ...ending, plan: label, planLabel: ladder.some((row) => row.name === plan) ? label : null };
  }
  for (const offer of ladder) {
    const sold = await deps.featureAccess.listPlanFeatures(offer.name);
    if (features.every((feature) => sold.has(feature))) return { ...ending, plan: null, planLabel: offer.label };
  }
  return { ...ending, plan: null, planLabel: null };
}
