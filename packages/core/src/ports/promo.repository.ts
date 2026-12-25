/** How much of a feature a grant gives, by feature key. A feature without a line has no number of its own. */
export type GrantLimits = Record<string, { count: number; window: "day" }>;

/** The plans that can be given for some days. */
export const GIFT_PLANS = ["plus", "pro"] as const;
export type GiftPlan = (typeof GIFT_PLANS)[number];

/** A code that opens features or a whole plan for whoever activates it. */
export interface PromoCode {
  /** Normalized (see `normalizePromoCode`). */
  code: string;
  features: string[];
  limits: GrantLimits | null;
  /** A whole plan instead of features (`features` is empty then); such a code always has `days`. */
  plan: GiftPlan | null;
  /** Days of access, counted for each person from their own activation; null = forever. */
  days: number | null;
  /** How many accounts may activate it; null = any number. */
  maxActivations: number | null;
  activations: number;
  /** The last moment it can be activated; null = no end. Access already given runs on past it. */
  validUntil: Date | null;
  isActive: boolean;
}

/** What was opened for one person: features on top of their plan, or a plan for some days. */
export interface FeatureGrant {
  id: number;
  userId: number;
  features: string[];
  limits: GrantLimits | null;
  plan: GiftPlan | null;
  /** The period in the ledger that a given plan runs on; its end and `expiresAt` move together. */
  subscriptionId: number | null;
  /** Null when an admin opened it by hand. */
  promoCode: string | null;
  grantedAt: Date;
  /** Null = forever. */
  expiresAt: Date | null;
  /** Set once the one extension for studying has been given. */
  extendedAt: Date | null;
  /** Set once the person has been told that the access is ending; never told twice. */
  noticedAt: Date | null;
}

export type PromoRefusal = "unknown" | "expired" | "used_up";

export type PromoActivation =
  | { status: "granted"; grant: FeatureGrant }
  | { status: "already"; grant: FeatureGrant }
  /** They hold a plan that the gift would only take away from; the code stays unspent. */
  | { status: "has_plan" }
  | { status: PromoRefusal };

export interface PromoRepository {
  findCode(code: string): Promise<PromoCode | null>;
  findGrantByCode(userId: number, code: string): Promise<FeatureGrant | null>;
  /** Atomic: two people racing for the last activation cannot both get it, nor one person two. */
  activate(userId: number, code: string, now: Date): Promise<PromoActivation>;
  /** Grants open at `now` (a given plan only while its period runs), the soonest to end first. */
  listOpenGrants(userId: number, now: Date): Promise<FeatureGrant[]>;
  /** Grants nobody has been told about yet that end inside the window. */
  findEndingBetween(from: Date, to: Date): Promise<FeatureGrant[]>;
  extend(grantId: number, expiresAt: Date, now: Date): Promise<void>;
  markNoticed(grantId: number, now: Date): Promise<void>;
}
