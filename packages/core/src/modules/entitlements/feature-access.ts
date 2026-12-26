import { logger } from "../../logger.js";
import type { FeatureAccessPort, FeatureAccessSubject } from "../../ports/feature-access.port.js";
import type { SettingsPort } from "../../ports/settings.port.js";
import type { TestAccountRepository } from "../../ports/test-account.repository.js";
import type { AudienceGroup, SubscriptionPlan } from "../../ports/user.repository.js";
import { isUnlimitedRole, resolveEntitlements } from "./entitlements.js";

interface PlanFeatureAccessReader {
  findFeaturesForPlan(planName: string): Promise<string[]>;
}

/** Features opened for one person on top of their plan (promo codes, the admin panel). */
interface FeatureGrantReader {
  listOpenGrants(userId: number, now: Date): Promise<{ features: string[] }[]>;
}

export interface FeatureAccessDeps {
  settings: Pick<SettingsPort, "getPlanLimit" | "getPlanLimits" | "getFeatureGroups">;
  planFeatureAccess: PlanFeatureAccessReader;
  grants: FeatureGrantReader;
  testAccounts: Pick<TestAccountRepository, "isTestAccount">;
}

/**
 * Real FeatureAccessPort: resolves the subject's entitlements from their plan
 * (DB limits + plan_feature_access) plus what was opened for them personally, with the
 * admin/tester role override, then grants access iff the resolved feature set contains
 * the requested feature.
 */
export function createFeatureAccess(deps: FeatureAccessDeps): FeatureAccessPort {
  async function resolve(
    plan: SubscriptionPlan,
    audienceGroup: AudienceGroup,
    userId?: number,
  ): Promise<ReadonlySet<string>> {
    // An internal role has everything already.
    const personal = userId !== undefined && !isUnlimitedRole(audienceGroup);
    const [config, plans, groups, planFeatures, grants, triesOut] = await Promise.all([
      deps.settings.getPlanLimit(plan),
      deps.settings.getPlanLimits(),
      deps.settings.getFeatureGroups(),
      deps.planFeatureAccess.findFeaturesForPlan(plan),
      personal ? deps.grants.listOpenGrants(userId, new Date()) : [],
      personal ? deps.testAccounts.isTestAccount(userId) : false,
    ]);

    // Fail closed: a missing config for a paid plan falls back to free (denying
    // features). Log it so a "my Pro lost grammar" report is diagnosable.
    if (!config && plan !== "free") {
      logger.warn({ plan }, "Plan limit config missing; falling back to free entitlements");
    }

    const granted = grants.flatMap((grant) => grant.features);
    return resolveEntitlements({
      audienceGroup,
      plan,
      planConfig: config,
      planFeatures: [...planFeatures, ...granted],
      groups,
      plans,
      triesOut,
    }).features;
  }

  function listFeatures(subject: FeatureAccessSubject): Promise<ReadonlySet<string>> {
    return resolve(subject.subscriptionPlan, subject.audienceGroup, subject.id);
  }

  return {
    listFeatures,

    // "product" on purpose: the upgrade screen must advertise what the plan
    // itself buys, not what the viewer's own role would unlock on top of it.
    listPlanFeatures: (plan: SubscriptionPlan) => resolve(plan, "product"),

    async checkFeatureAccess(subject: FeatureAccessSubject, feature: string) {
      const features = await listFeatures(subject);
      return features.has(feature) ? { hasAccess: true } : { hasAccess: false, reason: "requires_upgrade" };
    },
  };
}
