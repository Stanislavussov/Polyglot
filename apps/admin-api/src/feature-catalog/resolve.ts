import {
  ADMIN_GROUP,
  AI_CALL_WEIGHTS,
  type ConversationConfig,
  type FeatureGroups,
  type FeatureKey,
  type FeatureSwitches,
  isGroupedFeatureId,
  type MemeTalkConfig,
  type PhotoTranslateConfig,
  type PhotoWordsConfig,
  PLAN_FEATURES,
  type PlanLimitConfig,
  purchasableLadder,
  type QuickLookupConfig,
  resolveEntitlements,
  TESTER_GROUP,
  type WordExplainConfig,
} from "@polyglot/core";
import type { CatalogItem, CatalogSection, Gate, LimitId } from "./catalog.js";

const FREE_PLAN = "free";

export type CatalogPlan = PlanLimitConfig & { features: readonly string[] };

export interface CatalogConfigs {
  extension: Pick<QuickLookupConfig, "dailyByPlan">;
  photo: Pick<PhotoWordsConfig, "dailyByPlan">;
  photoTranslate: Pick<PhotoTranslateConfig, "dailyByPlan">;
  explain: Pick<WordExplainConfig, "dailyByPlan">;
  memes: Pick<MemeTalkConfig, "dailyByPlan">;
  conversation: Pick<ConversationConfig, "minutesPerMonth" | "lessonsPerMonth">;
}

/** `count` null: no number of its own. `shared`: other features spend the same day's credits. */
export type PlanAnswer = { count: number | null; per: "day" | "month" | "lifetime" | null; shared?: true } | null;

export interface ResolvedItem {
  /** What a change is addressed to; null when nothing here can be changed. */
  id: string | null;
  name: string;
  about: string;
  keywords: string;
  modes: readonly string[];
  /** Who it starts with: the cheapest plan that has it, or the role when no plan does. */
  group: { id: string; label: string };
  /** Whether another group can be chosen for it. */
  movable: boolean;
  /** Off: nobody has it, whatever the plans below say. They come back with it. */
  on: boolean;
  switchable: boolean;
  /** Its own number on each plan (null = no limit), when it has one. */
  limits: Record<string, number | null> | null;
  plans: Record<string, PlanAnswer>;
  parts: ResolvedItem[];
}

const byPlan = (table: Record<string, number | null>, plan: string, per: "day" | "month") => ({
  count: table[plan] === undefined ? 0 : table[plan],
  per,
});

const LIMITS: Record<LimitId, (plan: CatalogPlan, configs: CatalogConfigs) => NonNullable<PlanAnswer>> = {
  translations: (plan) => ({ count: plan.translationLimit, per: "month" }),
  videos: (plan) =>
    plan.videoWindow === "none"
      ? { count: 0, per: null }
      : { count: plan.videoLimit, per: plan.videoWindow === "monthly" ? "month" : "lifetime" },
  mentor: (plan) => ({ count: plan.mentorDailyLimit, per: "day" }),
  grammar: (plan) => ({ count: plan.grammarCheckDailyLimit, per: "day" }),
  extension: ({ name }, { extension }) => byPlan(extension.dailyByPlan, name, "day"),
  photo: ({ name }, { photo }) => byPlan(photo.dailyByPlan, name, "day"),
  photoTranslate: ({ name }, { photoTranslate }) => byPlan(photoTranslate.dailyByPlan, name, "day"),
  explain: ({ name }, { explain }) => byPlan(explain.dailyByPlan, name, "day"),
  memes: ({ name }, { memes }) => byPlan(memes.dailyByPlan, name, "day"),
  talk: ({ name }, { conversation }) => byPlan(conversation.minutesPerMonth, name, "month"),
  lessons: ({ name }, { conversation }) => byPlan(conversation.lessonsPerMonth, name, "month"),
};

/** The product reads the monthly translation number as the day's credits for every other AI call (`checkAiQuota`). */
function poolAnswer(plan: CatalogPlan, call: NonNullable<Gate["pool"]>): NonNullable<PlanAnswer> {
  if (plan.translationLimit === null) return { count: null, per: null };
  const cost = plan.creditCost * AI_CALL_WEIGHTS[call];
  return { count: Math.floor(plan.translationLimit / cost), per: "day", shared: true };
}

/** Everything the list is worked out from. */
export interface CatalogState {
  plans: CatalogPlan[];
  configs: CatalogConfigs;
  /** As set, without the switches: a feature that is off still has its place among the plans. */
  groups: FeatureGroups;
  switches: FeatureSwitches;
}

/** The access key of an item: what the plans sell, or a game or activity with a group of its own. */
export function keyOf(item: CatalogItem): FeatureKey | null {
  return item.gate?.key ?? (isGroupedFeatureId(item.feature) ? item.feature : null);
}

export function canMove(item: CatalogItem): boolean {
  const key = keyOf(item);
  return key !== null && key === item.feature && (isGroupedFeatureId(key) || PLAN_FEATURES.includes(key));
}

/** The name its switch is kept under; null for the base of the product, which is always on. */
export function switchOf(item: CatalogItem): string | null {
  return item.signIn ?? (canMove(item) ? keyOf(item) : null);
}

function planAnswer(item: CatalogItem, plan: CatalogPlan, { plans, configs, groups }: CatalogState): PlanAnswer {
  const gate = item.gate ?? {};
  if (gate.adminOnly) return null;
  const key = keyOf(item);
  if (key) {
    const { features } = resolveEntitlements({
      audienceGroup: "product",
      plan: plan.name,
      planConfig: plan,
      planFeatures: [...plan.features],
      groups,
      plans,
    });
    if (!features.has(key)) return null;
  }
  const answer = gate.limit
    ? LIMITS[gate.limit](plan, configs)
    : gate.pool
      ? poolAnswer(plan, gate.pool)
      : { count: null, per: null };
  if (answer.count === null) return { count: null, per: null };
  return answer.count > 0 ? answer : null;
}

export const ROLE_LABELS = { [TESTER_GROUP]: "Testers and admins", [ADMIN_GROUP]: "Admins only" };

function roleOf(item: CatalogItem, groups: FeatureGroups): ResolvedItem["group"] {
  const tester = resolveEntitlements({
    audienceGroup: "tester",
    plan: FREE_PLAN,
    planConfig: null,
    planFeatures: [],
    groups,
  });
  const key = keyOf(item);
  const id = item.gate?.adminOnly || (key && !tester.features.has(key)) ? ADMIN_GROUP : TESTER_GROUP;
  return { id, label: ROLE_LABELS[id] ?? id };
}

function resolveItem(item: CatalogItem, shown: CatalogPlan[], state: CatalogState, wholeOn = true): ResolvedItem {
  const answers = shown.map((plan) => [plan, planAnswer(item, plan, state)] as const);
  const first = answers.find(([, answer]) => answer)?.[0];
  const limit = item.gate?.limit;
  const movable = canMove(item);
  const on = wholeOn && state.switches[item.signIn ?? keyOf(item) ?? ""] !== false;
  return {
    id: item.signIn ?? (item.feature && (movable || limit) ? item.feature : null),
    name: item.name,
    about: item.about,
    keywords: item.keywords,
    modes: item.modes ?? [],
    group: first ? { id: first.name, label: first.label } : roleOf(item, state.groups),
    movable,
    on,
    switchable: switchOf(item) !== null,
    limits:
      item.feature && limit
        ? Object.fromEntries(shown.map((plan) => [plan.name, LIMITS[limit](plan, state.configs).count]))
        : null,
    plans: Object.fromEntries(answers.map(([plan, answer]) => [plan.name, answer])),
    parts: (item.parts ?? []).map((part) => resolveItem(part, shown, state, on)),
  };
}

/** Free and the plans on sale, cheapest first. */
function shownPlans(all: CatalogPlan[]): CatalogPlan[] {
  const free = all.filter(({ name }) => name === FREE_PLAN);
  const sold = purchasableLadder(all).flatMap(({ name }) => all.find((plan) => plan.name === name) ?? []);
  return [...free, ...sold.filter(({ name }) => name !== FREE_PLAN)];
}

/** The list as it stands today. */
export function resolveCatalog(catalog: readonly CatalogSection[], state: CatalogState) {
  const shown = shownPlans(state.plans);
  return {
    plans: shown.map(({ name, label }) => ({ name, label })),
    roles: Object.entries(ROLE_LABELS).map(([id, label]) => ({ id, label })),
    sections: catalog.map(({ category, name, items }) => ({
      category,
      name,
      items: items.map((item) => resolveItem(item, shown, state)),
    })),
  };
}

export function resolveOne(item: CatalogItem, state: CatalogState): ResolvedItem {
  return resolveItem(item, shownPlans(state.plans), state);
}
