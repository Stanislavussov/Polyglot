/** A code that opens features for whoever activates it. */
export interface PromoCode {
  /** Normalized (see `normalizePromoCode`). */
  code: string;
  features: string[];
  /** Days of access, counted for each person from their own activation; null = forever. */
  days: number | null;
  /** How many accounts may activate it; null = any number. */
  maxActivations: number | null;
  activations: number;
  /** The last moment it can be activated; null = no end. Access already given runs on past it. */
  validUntil: Date | null;
  isActive: boolean;
}

/** Features opened for one person on top of their plan. */
export interface FeatureGrant {
  id: number;
  userId: number;
  features: string[];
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
  | { status: PromoRefusal };

export interface PromoRepository {
  findCode(code: string): Promise<PromoCode | null>;
  findGrantByCode(userId: number, code: string): Promise<FeatureGrant | null>;
  /** Atomic: two people racing for the last activation cannot both get it, nor one person two. */
  activate(userId: number, code: string, now: Date): Promise<PromoActivation>;
  /** Grants open at `now`, the soonest to end first. */
  listOpenGrants(userId: number, now: Date): Promise<FeatureGrant[]>;
  /** Grants nobody has been told about yet that end inside the window. */
  findEndingBetween(from: Date, to: Date): Promise<FeatureGrant[]>;
  extend(grantId: number, expiresAt: Date, now: Date): Promise<void>;
  /** `onSite`: nobody could be told in Telegram, so the website says it until the person closes the line. */
  markNoticed(grantId: number, now: Date, onSite: boolean): Promise<void>;
  /** The ending the website still has to mention, or null. */
  findSiteNotice(userId: number, now: Date): Promise<FeatureGrant | null>;
  dismissSiteNotice(userId: number): Promise<void>;
}
