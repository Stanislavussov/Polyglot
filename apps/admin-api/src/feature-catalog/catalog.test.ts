/**
 * Spec — the full list of features in the admin panel.
 * 1. Every feature the product counts and every paid key is in the list, once: a new one cannot be forgotten.
 * 2. Who has a feature comes from the plans: moving it to another plan moves it here.
 * 3. A number is the plan's own; a zero is "not in the plan"; the shared credits are counted in uses.
 * 4. What no plan gives says which role has it, whatever a plan's settings claim.
 * 5. The columns are Free and the plans on sale, cheapest first.
 */
import {
  ALL_FEATURES,
  DEFAULT_CONVERSATION_CONFIG,
  DEFAULT_PHOTO_WORDS_CONFIG,
  DEFAULT_QUICK_LOOKUP_CONFIG,
  DEFAULT_WORD_EXPLAIN_CONFIG,
  PRODUCT_FEATURES,
} from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_CATALOG } from "../plan-catalog.js";
import { type CatalogItem, FEATURE_CATALOG } from "./catalog.js";
import { type CatalogPlan, type ResolvedItem, resolveCatalog } from "./resolve.js";

const configs = {
  extension: DEFAULT_QUICK_LOOKUP_CONFIG,
  photo: DEFAULT_PHOTO_WORDS_CONFIG,
  explain: DEFAULT_WORD_EXPLAIN_CONFIG,
  conversation: DEFAULT_CONVERSATION_CONFIG,
};
const plans: CatalogPlan[] = [...DEFAULT_PLAN_CATALOG].reverse();
const change = (name: string, patch: Partial<CatalogPlan>) =>
  plans.map((plan) => (plan.name === name ? { ...plan, ...patch } : plan));
const flat = <T extends { parts?: readonly T[] }>(items: readonly T[]): T[] =>
  items.flatMap((item) => [item, ...flat(item.parts ?? [])]);

function find(name: string, from = plans): ResolvedItem {
  const { sections } = resolveCatalog(FEATURE_CATALOG, from, configs);
  const item = flat(sections.flatMap(({ items }) => items)).find((candidate) => candidate.name === name);
  if (!item) throw new Error(`no ${name}`);
  return item;
}

// Sold keys whose buttons left the card: the mentor answers grammar now.
const RETIRED = ["grammarBreakdown", "grammarDetail"];
// Opened for one person, never by a plan: the row of the extension says so.
const PERSONAL = ["extension"];

describe("the full list of features", () => {
  const items: CatalogItem[] = flat(FEATURE_CATALOG.flatMap(({ items }) => items));

  it("has every feature once, and every paid key", () => {
    expect(items.flatMap(({ feature }) => feature ?? []).sort()).toEqual([...PRODUCT_FEATURES].sort());
    const keys = new Set<string>(items.flatMap(({ gate }) => gate?.key ?? []));
    expect(ALL_FEATURES.filter((key) => !keys.has(key)).sort()).toEqual([...RETIRED, ...PERSONAL].sort());
    expect(new Set(items.map(({ name }) => name)).size).toBe(items.length);
  });

  it("shows Free and the plans on sale, cheapest first", () => {
    const { plans: columns } = resolveCatalog(FEATURE_CATALOG, plans, configs);
    expect(columns.map(({ name }) => name)).toEqual(["free", "plus", "pro"]);
  });

  it.each([
    [
      "Word snake",
      "Free",
      [
        { count: null, per: null },
        { count: null, per: null },
      ],
    ],
    [
      "Translation card",
      "Free",
      [
        { count: 30, per: "month" },
        { count: null, per: null },
      ],
    ],
    [
      "Words from articles",
      "Free",
      [
        { count: 10, per: "day", shared: true },
        { count: null, per: null },
      ],
    ],
    ["Words from videos", "Plus", [null, { count: 20, per: "month" }]],
    ["Mentor", "Plus", [null, { count: 30, per: "day" }]],
    ["Voice input", "Pro", [null, null]],
    ["Lesson with a teacher", "Testers and admins", [null, null]],
    ["Conversation with the tutor", "Admins only", [null, null]],
    ["Word packs", "Admins only", [null, null]],
  ])("%s starts with %s", (name, group, [free, plus]) => {
    expect(find(name)).toMatchObject({ group, plans: { free, plus } });
  });

  it("follows a change of the plans", () => {
    expect(find("Voice input", change("plus", { features: ["voiceInput"] })).group).toBe("Plus");
    expect(find("Grammar check", change("free", { grammarCheckDailyLimit: 0 }))).toMatchObject({
      group: "Plus",
      plans: { free: null },
    });
    expect(find("My mistakes", change("pro", { features: ["liveConversation"] })).group).toBe("Testers and admins");
  });

  it("shows a piece of a game with a gate of its own", () => {
    expect(find("Explain it to the monster")).toMatchObject({
      group: "Free",
      parts: [{ group: "Pro", plans: { pro: { count: 150, per: "day" } } }],
    });
  });
});
