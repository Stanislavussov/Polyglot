import { type AccessId, FEATURE_GATES, type FeatureState, type PaidFeatureId } from "@polyglot/core/paid-features";
import type { PlanRowId } from "../lib/plan-rows";
import type { Learner } from "./learner";
import { isTriedOut, type TriedOut } from "./tried-out";

/** What the learner may open. Which plan includes which feature is data the server turns into one state per feature. */
export interface Access {
  /**
   * Open until the server has said otherwise: the routes check again, and a wrong lock is worse than a late one. Only what
   * is still being tried out waits for the answer, or it would show itself to everybody for a moment; whoever had it on the
   * last visit has it at once.
   */
  of: (id: AccessId) => FeatureState;
  /**
   * A card keeps the lock it was made with, and the translation history keeps the card for weeks: once the plan or the role
   * has opened the feature, that lock is out of date.
   */
  current: (id: PaidFeatureId, kept: FeatureState) => FeatureState;
  /** Pressed, it shows the plans instead of opening. */
  opensPlans: (id: AccessId) => boolean;
  /** For lists of many entries (menus, tiles): the feature to buy before this entry opens, or null when it opens. */
  needsPlan: (id: AccessId | undefined) => PlanRowId | null;
}

export function createAccess({ learner, triedOut }: { learner: Learner; triedOut: TriedOut }): Access {
  const said = (id: AccessId): FeatureState | undefined => learner.get().me?.access?.[id];
  const of = (id: AccessId): FeatureState =>
    said(id) ?? (isTriedOut(id) && !triedOut.get().offered.has(id) ? "off" : "ok");
  const opensPlans = (id: AccessId) => FEATURE_GATES[of(id)].opensPlans;
  return {
    of,
    current(id, kept) {
      // "off" too: a lock on what is switched off for everybody would offer plans that do not have it.
      const now = said(id);
      return kept === "locked" && (now === "ok" || now === "off") ? now : kept;
    },
    opensPlans,
    needsPlan(id) {
      if (!id || !opensPlans(id)) return null;
      return id === "videos" ? "video" : id;
    },
  };
}
