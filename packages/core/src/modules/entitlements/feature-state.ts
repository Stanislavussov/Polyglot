import type { FeatureAccessPort, FeatureAccessSubject } from "../../ports/feature-access.port.js";
import { type FeatureGroups, groupOf, isRoleGroup, isSwitchedOff } from "./feature-groups.js";
import type { FeatureState } from "./paid-features.js";

/**
 * Each feature's state for one viewer, from ONE plan lookup. The bot's lock badges
 * and the web card's locks read this, so the two channels can never disagree on
 * what a plan unlocks.
 */
export async function resolveFeatureStates<K extends string>(
  access: FeatureAccessPort,
  subject: FeatureAccessSubject,
  features: readonly K[],
  off: ReadonlySet<string> = new Set(),
  groups: FeatureGroups = {},
): Promise<Map<K, FeatureState>> {
  const granted = await access.listFeatures(subject);
  return new Map(
    features.map((feature) => {
      if (off.has(feature) || isSwitchedOff(groups, feature)) return [feature, "off"];
      if (granted.has(feature)) return [feature, "ok"];
      // Kept to testers or admins: there is no plan to buy it with, so it is not shown as locked.
      return [feature, isRoleGroup(groupOf(groups, feature)) ? "off" : "locked"];
    }),
  );
}
