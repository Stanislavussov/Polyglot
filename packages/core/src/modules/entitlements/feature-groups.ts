import { ADMIN_GROUP, defaultGroup, isGroupedFeatureId, OFF_GROUP, TESTER_GROUP } from "./paid-features.js";

/** Who each feature starts with: a plan's name or a role. A feature that is not here is where it starts by default. */
export type FeatureGroups = Readonly<Record<string, string>>;

/** Ways to sign in that can be switched off. Telegram never is: it is the way in that every bot user has. */
export type SignInSwitch = "google" | "passkey";

/** On or off, by feature or way to sign in. What is not here is on. */
export type FeatureSwitches = Readonly<Record<string, boolean>>;

/** Until the admin panel says otherwise. Passkeys work badly for learners (owner, 2026-12-25). */
export const DEFAULT_FEATURE_SWITCHES: FeatureSwitches = { passkey: false };

/** The switch is kept apart from the group, so a feature switched on again starts where it did before. */
export function withSwitches(groups: FeatureGroups, switches: FeatureSwitches): FeatureGroups {
  const off = Object.keys(switches).filter((id) => switches[id] === false);
  return { ...groups, ...Object.fromEntries(off.map((id) => [id, OFF_GROUP])) };
}

export function isSwitchedOff(groups: FeatureGroups, id: string): boolean {
  return groups[id] === OFF_GROUP;
}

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
  return group === TESTER_GROUP || group === ADMIN_GROUP || group === OFF_GROUP;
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
