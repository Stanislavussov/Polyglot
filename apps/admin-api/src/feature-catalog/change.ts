import { isGroupedFeatureId, isRoleGroup, planReaches } from "@polyglot/core";
import type { CatalogItem, LimitId } from "./catalog.js";
import {
  type CatalogConfigs,
  type CatalogPlan,
  type CatalogState,
  canMove,
  keyOf,
  resolveOne,
  switchOf,
} from "./resolve.js";

export interface FeatureChange {
  /** A plan's name or a role: who it starts with. */
  group?: string | undefined;
  /** Its number on each plan named; null = no limit, 0 = not in the plan. */
  limits?: Record<string, number | null> | undefined;
  /** false: nobody has it until it is switched on again. */
  on?: boolean | undefined;
}

export type ChangeOutcome = { ok: true; state: CatalogState } | { ok: false; error: string };

type Numbers = Record<string, number | null>;

const inPlans = (plans: CatalogPlan[], numbers: Numbers, patch: (count: number | null, plan: CatalogPlan) => object) =>
  plans.map((plan) => (plan.name in numbers ? { ...plan, ...patch(numbers[plan.name] ?? null, plan) } : plan));

const inConfig =
  <K extends keyof CatalogConfigs>(config: K, table: keyof CatalogConfigs[K]) =>
  (state: CatalogState, numbers: Numbers): CatalogState => ({
    ...state,
    configs: {
      ...state.configs,
      [config]: { ...state.configs[config], [table]: { ...(state.configs[config][table] as Numbers), ...numbers } },
    },
  });

/** Where each number is kept: the place the product itself reads it from. */
const WRITE: Record<LimitId, (state: CatalogState, numbers: Numbers) => CatalogState> = {
  translations: (state, numbers) => ({
    ...state,
    plans: inPlans(state.plans, numbers, (translationLimit) => ({ translationLimit })),
  }),
  mentor: (state, numbers) => ({
    ...state,
    plans: inPlans(state.plans, numbers, (mentorDailyLimit) => ({ mentorDailyLimit })),
  }),
  grammar: (state, numbers) => ({
    ...state,
    plans: inPlans(state.plans, numbers, (grammarCheckDailyLimit) => ({ grammarCheckDailyLimit })),
  }),
  videos: (state, numbers) => ({
    ...state,
    // The window says whether a plan has videos at all, and only a plan without them gets the starter one.
    plans: inPlans(state.plans, numbers, (videoLimit, { videoWindow }) => ({
      videoLimit,
      videoWindow: videoLimit === 0 ? "none" : videoWindow === "none" ? "monthly" : videoWindow,
    })),
  }),
  extension: inConfig("extension", "dailyByPlan"),
  photo: inConfig("photo", "dailyByPlan"),
  photoTranslate: inConfig("photoTranslate", "dailyByPlan"),
  explain: inConfig("explain", "dailyByPlan"),
  memes: inConfig("memes", "dailyByPlan"),
  talk: inConfig("conversation", "minutesPerMonth"),
  lessons: inConfig("conversation", "lessonsPerMonth"),
};

function move(state: CatalogState, key: string, group: string): CatalogState {
  const { [key]: _before, ...others } = state.groups;
  if (isGroupedFeatureId(key)) return { ...state, groups: { ...others, [key]: group } };
  // Sold one by one: the plans' own lists say who has it, and a role is kept only while no plan has it.
  const closed = isRoleGroup(group);
  return {
    ...state,
    groups: closed ? { ...others, [key]: group } : others,
    plans: state.plans.map((plan) => {
      const without = plan.features.filter((feature) => feature !== key);
      const has = !closed && planReaches(state.plans, plan.name, group);
      return { ...plan, features: has ? [...without, key] : without };
    }),
  };
}

/** The state after the change, or why it would not do what was asked. */
export function changeFeature(item: CatalogItem, change: FeatureChange, state: CatalogState): ChangeOutcome {
  const key = keyOf(item);
  const limit = item.gate?.limit;
  const { group, limits, on } = change;
  let next = state;
  if (on !== undefined) {
    const id = switchOf(item);
    if (!id) return { ok: false, error: `${item.name} is always on` };
    next = { ...next, switches: { ...next.switches, [id]: on } };
  }
  if (limits) {
    if (!limit) return { ok: false, error: `${item.name} has no number of its own` };
    if (Object.keys(limits).some((name) => !state.plans.some((plan) => plan.name === name))) {
      return { ok: false, error: "There is no such plan" };
    }
    if (limit === "translations" && Object.values(limits).includes(0)) {
      return { ok: false, error: "Every plan needs some translations: the day's shared credits are the same number" };
    }
    next = WRITE[limit](next, limits);
  }
  if (group !== undefined) {
    if (!key || !canMove(item)) return { ok: false, error: `${item.name} cannot be moved` };
    if (!isRoleGroup(group) && !state.plans.some((plan) => plan.name === group)) {
      return { ok: false, error: "There is no such plan" };
    }
    next = move(next, key, group);
    const now = resolveOne(item, next).group;
    if (now.id !== group) {
      return {
        ok: false,
        error: `Give it a number above 0 there first: as it stands, it would start with ${now.label}`,
      };
    }
  }
  return { ok: true, state: next };
}
