import { ADMIN_GROUP, defaultGroup, isGroupedFeatureId, TESTER_GROUP } from "./paid-features.js";

/** Who each feature starts with: a plan's name or a role. A feature that is not here is where it starts by default. */
export type FeatureGroups = Readonly<Record<string, string>>;

export interface PlanPrice {
  name: string;
  priceUsdCents: number | null;
}

const FREE_PLAN = "free";

/** null = a sold feature nobody has kept to a role: the plans' own lists decide. */
export function groupOf(groups: FeatureGroups, feature: string): string | null {
  return groups[feature] ?? (isGroupedFeatureId(feature) ? defaultGroup(feature) : null);
}

export function isRoleGroup(group: string | null): boolean {
  return group === TESTER_GROUP || group === ADMIN_GROUP;
}

/**
 * A plan has what the cheaper plans have. One without a price is internal and above them all; a group whose plan was
 * deleted is above the ones on sale too, so a feature that was sold does not turn free by itself.
 */
export function planReaches(plans: readonly PlanPrice[], plan: string, group: string): boolean {
  const rank = (name: string, unknown: number): number => {
    if (name === FREE_PLAN) return 0;
    const found = plans.find((candidate) => candidate.name === name);
    return found ? (found.priceUsdCents ?? Number.POSITIVE_INFINITY) : unknown;
  };
  return rank(plan, 0) >= rank(group, Number.POSITIVE_INFINITY);
}
