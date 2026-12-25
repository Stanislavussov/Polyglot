import {
  AI_CALL_WEIGHTS,
  type ConversationConfig,
  type PhotoWordsConfig,
  type PlanLimitConfig,
  purchasableLadder,
  type QuickLookupConfig,
  resolveEntitlements,
  type WordExplainConfig,
} from "@polyglot/core";
import type { CatalogItem, CatalogSection, Gate, LimitId } from "./catalog.js";

const FREE_PLAN = "free";

export type CatalogPlan = PlanLimitConfig & { features: readonly string[] };

export interface CatalogConfigs {
  extension: Pick<QuickLookupConfig, "dailyByPlan">;
  photo: Pick<PhotoWordsConfig, "dailyByPlan">;
  explain: Pick<WordExplainConfig, "dailyByPlan">;
  conversation: Pick<ConversationConfig, "minutesPerMonth" | "lessonsPerMonth">;
}

/** `count` null: no number of its own. `shared`: other features spend the same day's credits. */
export type PlanAnswer = { count: number | null; per: "day" | "month" | "lifetime" | null; shared?: true } | null;

export interface ResolvedItem {
  name: string;
  about: string | null;
  modes: readonly string[];
  /** Who it starts with: the name of the cheapest plan that has it, or the role when no plan does. */
  group: string;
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
  explain: ({ name }, { explain }) => byPlan(explain.dailyByPlan, name, "day"),
  talk: ({ name }, { conversation }) => byPlan(conversation.minutesPerMonth, name, "month"),
  lessons: ({ name }, { conversation }) => byPlan(conversation.lessonsPerMonth, name, "month"),
};

/** The product reads the monthly translation number as the day's credits for every other AI call (`checkAiQuota`). */
function poolAnswer(plan: CatalogPlan, call: NonNullable<Gate["pool"]>): NonNullable<PlanAnswer> {
  if (plan.translationLimit === null) return { count: null, per: null };
  const cost = plan.creditCost * AI_CALL_WEIGHTS[call];
  return { count: Math.floor(plan.translationLimit / cost), per: "day", shared: true };
}

function planAnswer(gate: Gate, plan: CatalogPlan, configs: CatalogConfigs): PlanAnswer {
  if (gate.adminOnly) return null;
  if (gate.key) {
    const { features } = resolveEntitlements({
      audienceGroup: "product",
      plan: plan.name,
      planConfig: plan,
      planFeatures: [...plan.features],
    });
    if (!features.has(gate.key)) return null;
  }
  const answer = gate.limit
    ? LIMITS[gate.limit](plan, configs)
    : gate.pool
      ? poolAnswer(plan, gate.pool)
      : { count: null, per: null };
  if (answer.count === null) return { count: null, per: null };
  return answer.count > 0 ? answer : null;
}

function roleOf(gate: Gate): string {
  if (gate.adminOnly) return "Admins only";
  const tester = resolveEntitlements({ audienceGroup: "tester", plan: FREE_PLAN, planConfig: null, planFeatures: [] });
  if (gate.key && !tester.features.has(gate.key)) return "Admins only";
  return "Testers and admins";
}

function resolveItem(item: CatalogItem, plans: CatalogPlan[], configs: CatalogConfigs): ResolvedItem {
  const gate = item.gate ?? {};
  const answers = plans.map((plan) => [plan, planAnswer(gate, plan, configs)] as const);
  return {
    name: item.name,
    about: item.about ?? null,
    modes: item.modes ?? [],
    group: answers.find(([, answer]) => answer)?.[0].label ?? roleOf(gate),
    plans: Object.fromEntries(answers.map(([plan, answer]) => [plan.name, answer])),
    parts: (item.parts ?? []).map((part) => resolveItem(part, plans, configs)),
  };
}

/** The list as it stands today: Free and the plans on sale, cheapest first. */
export function resolveCatalog(catalog: readonly CatalogSection[], all: CatalogPlan[], configs: CatalogConfigs) {
  const featuresOf = new Map(all.map((plan) => [plan.name, plan.features]));
  const free = all.filter(({ name }) => name === FREE_PLAN);
  const sold = purchasableLadder(all).filter(({ name }) => name !== FREE_PLAN);
  const plans = [...free, ...sold].map((plan) => ({ ...plan, features: featuresOf.get(plan.name) ?? [] }));
  return {
    plans: plans.map(({ name, label }) => ({ name, label })),
    sections: catalog.map(({ category, name, items }) => ({
      category,
      name,
      items: items.map((item) => resolveItem(item, plans, configs)),
    })),
  };
}
