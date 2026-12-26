/**
 * The features a plan sells, by id: what a paid button names itself with, and what the plan table lists.
 * Ships to the browser through `@polyglot/core/paid-features`, so it imports nothing.
 */

/** In the order the plans list them. `video` is an allowance of the plan, the rest are keys of its feature set. */
export const PAID_FEATURE_IDS = [
  "video",
  "clarification",
  "pronunciation",
  "voiceInput",
  "photoTranslate",
  "mentor",
  "etymology",
] as const;

export type PaidFeatureId = (typeof PAID_FEATURE_IDS)[number];

/**
 * What is opened by a group alone, set in the admin panel (`feature_groups`), and by nothing else. The names are those of
 * `PRODUCT_FEATURES`, so a route, a page of the website and this list speak of the same thing.
 */
export const GROUPED_FEATURE_IDS = [
  "photo",
  "run",
  "snake",
  "feed",
  "explain",
  "slope",
  "lock",
  "radio",
  "pick",
  "expressions",
  "memes",
  "videos",
  "articles",
  "rules",
  "grammar",
  "lesson",
  "mistakes",
  "talk",
  "kids",
  "path",
  "shortRoute",
] as const;

export type GroupedFeatureId = (typeof GROUPED_FEATURE_IDS)[number];

export function isGroupedFeatureId(id: unknown): id is GroupedFeatureId {
  return (GROUPED_FEATURE_IDS as readonly unknown[]).includes(id);
}

/** Groups that are no plan. The prefix keeps them apart from a plan somebody names "admin". */
export const TESTER_GROUP = "role:tester";
export const ADMIN_GROUP = "role:admin";
/** Switched off in the admin panel: nobody has it, admins included. */
export const OFF_GROUP = "role:nobody";

const TRIED_OUT: ReadonlySet<GroupedFeatureId> = new Set(["lesson", "memes", "mistakes", "path", "radio", "rules"]);

/** Where a feature starts until the admin panel moves it: everybody, but for what is still being tried out. */
export function defaultGroup(id: GroupedFeatureId): string {
  if (id === "talk") return ADMIN_GROUP;
  return TRIED_OUT.has(id) ? TESTER_GROUP : "free";
}

/** Everything the website asks about before it draws a button, a tile or a page. */
export type AccessId = PaidFeatureId | GroupedFeatureId;

/** The message with its name: the one its tile on the website has. */
export function groupedFeatureLabel(id: GroupedFeatureId) {
  if (id === "photo") return "web.photo.open";
  return id === "shortRoute" ? "web.short.title" : (`web.learn.hub.${id}.title` as const);
}

/** "off" = switched off for everyone (the admin panel, or TTS disabled) or kept to testers and admins; "locked" = the plan does not include it. */
export type FeatureState = "ok" | "locked" | "off";

export interface FeatureGate {
  shown: boolean;
  /** Wears the gem and says "Paid plan" to a screen reader. */
  gem: boolean;
  /** Pressed, it opens the plans instead of acting. */
  opensPlans: boolean;
}

/** One line per state: a state added in core does not compile until it has its line here. */
export const FEATURE_GATES: Record<FeatureState, FeatureGate> = {
  ok: { shown: true, gem: false, opensPlans: false },
  locked: { shown: true, gem: true, opensPlans: true },
  off: { shown: false, gem: false, opensPlans: false },
};

export function isPaidFeatureId(id: unknown): id is PaidFeatureId {
  return (PAID_FEATURE_IDS as readonly unknown[]).includes(id);
}

export function planIncludes(plan: { video: boolean; features: readonly string[] }, id: PaidFeatureId): boolean {
  return id === "video" ? plan.video : plan.features.includes(id);
}
