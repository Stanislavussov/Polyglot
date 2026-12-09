import { planFeatureAccessRepository, rateLimitPlanRepository } from "@polyglot/adapter-db";
import { featureKeySchema } from "@polyglot/admin-contracts";
import type { z } from "zod";

type FeatureKey = z.infer<typeof featureKeySchema>;

export interface PlanCatalogEntry {
  name: string;
  label: string;
  translationLimit: number | null;
  creditCost: number;
  videoLimit: number | null;
  videoWindow: "none" | "lifetime" | "monthly";
  mentorDailyLimit: number | null;
  /** Grammar checks per UTC day; null = unlimited, 0 = not in the plan. */
  grammarCheckDailyLimit: number | null;
  /** AI credits per UTC day for every call except translate; null = unmetered. */
  aiCreditsPerDay: number | null;
  /** Daily credit ceiling; null = the built-in default, never "no ceiling". */
  dailyCreditCeiling: number | null;
  priceUsdCents: number | null;
  isActive: boolean;
  isDefault: boolean;
  features: FeatureKey[];
}

// Task 91 tier ladder — the shape a fresh database starts with: Free collects and
// remembers, Plus understands, Pro speaks (`@docs/tasks/91-tier-ladder-and-friendly-limits.md`).
//
// The learning loop (translate → save → review → progress) is what a general
// chatbot does not do, so Free keeps it generous: 300 translations a month, the
// dictionary and reviews unmetered. Every paid feature gets a taste in Free — a few
// mentor turns a day, a few videos a month, one short live call — because nobody
// upgrades for a button they never pressed. Free is also what the reverse trial
// expires onto (Task 84), so it must stay a smaller product, not a wall.
//
// Plus is unmetered on purpose: priced on the assumption that a typical subscriber
// never approaches a cap. It holds everything about understanding a word, word
// audio included. Pro adds speaking: voice input and the big live-call pool.
//
// The grammar check is in every tier, so it has no feature key: its daily limit is
// the gate (5 free, 50 Plus, unlimited above), and `0` would take it off a plan.
const FREE_FEATURES: FeatureKey[] = ["mentor", "liveConversation"];
const GRAMMAR_FEATURES: FeatureKey[] = ["grammarBreakdown", "etymology", "grammarDetail"];
const PLUS_FEATURES: FeatureKey[] = [
  ...GRAMMAR_FEATURES,
  "clarification",
  "mentor",
  "pronunciation",
  "liveConversation",
];
const PRO_FEATURES: FeatureKey[] = [...PLUS_FEATURES, "voiceInput"];

export const DEFAULT_PLAN_CATALOG: PlanCatalogEntry[] = [
  {
    name: "free",
    label: "Free",
    translationLimit: 300,
    creditCost: 1,
    videoLimit: 3,
    videoWindow: "monthly",
    mentorDailyLimit: 3,
    grammarCheckDailyLimit: 5,
    // Its own number since the monthly translations grew: articles and word picks
    // keep the daily budget free had before.
    aiCreditsPerDay: 30,
    dailyCreditCeiling: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: true,
    features: FREE_FEATURES,
  },
  {
    name: "plus",
    label: "Plus",
    translationLimit: null,
    creditCost: 1,
    videoLimit: 20,
    videoWindow: "monthly",
    // The mentor model is priced above the translate default, so unmetered
    // Plus still caps the expensive calls; unlimited mentor is Pro's pitch.
    mentorDailyLimit: 30,
    grammarCheckDailyLimit: 50,
    aiCreditsPerDay: null,
    dailyCreditCeiling: null,
    priceUsdCents: 500,
    isActive: true,
    isDefault: false,
    features: PLUS_FEATURES,
  },
  {
    name: "pro",
    label: "Pro",
    translationLimit: null,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    aiCreditsPerDay: null,
    dailyCreditCeiling: null,
    priceUsdCents: 1000,
    isActive: true,
    isDefault: false,
    features: PRO_FEATURES,
  },
  {
    name: "unlimited",
    label: "Unlimited",
    translationLimit: null,
    creditCost: 1,
    videoLimit: null,
    videoWindow: "monthly",
    mentorDailyLimit: null,
    grammarCheckDailyLimit: null,
    aiCreditsPerDay: null,
    dailyCreditCeiling: null,
    priceUsdCents: null,
    isActive: true,
    isDefault: false,
    features: PRO_FEATURES,
  },
];

/**
 * Bootstrap-only: creates catalog plans (columns + feature junction) that are
 * missing and leaves every existing plan completely untouched. The admin panel
 * is the source of truth for limits, prices AND feature access from the moment
 * a plan row exists — the same ownership rule the AI-model and word-picker
 * blocks of the seed already follow. Re-asserting rows here would silently
 * revert an admin's edits on every production deploy.
 *
 * Consequence for rollouts: editing DEFAULT_PLAN_CATALOG affects FRESH
 * databases only. Shipping a new feature key to existing environments (prod,
 * dev) means granting it on the Rate Limits page — adding it to a plan's
 * `features` here alone leaves it gated off for every current user.
 */
export async function bootstrapPlanCatalog(catalog: PlanCatalogEntry[] = DEFAULT_PLAN_CATALOG): Promise<string[]> {
  const existing = new Set((await rateLimitPlanRepository.findAll()).map((plan) => plan.name));
  const created: string[] = [];
  for (const { features, ...plan } of catalog) {
    if (existing.has(plan.name)) continue;
    await rateLimitPlanRepository.upsert({ ...plan, aiModelId: null });
    await planFeatureAccessRepository.setFeaturesForPlan(plan.name, features);
    created.push(plan.name);
  }
  return created;
}
