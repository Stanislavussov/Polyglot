/**
 * Spec — the full list of features in the admin panel.
 * 1. Every feature the product counts and every paid key is in the list, once: a new one cannot be forgotten.
 * 2. Who has a feature comes from the plans: moving it to another plan moves it here.
 * 3. A number is the plan's own; a zero is "not in the plan"; the shared credits are counted in uses.
 * 4. What no plan gives says which role has it, whatever a plan's settings claim.
 * 6. Any game, activity or sold feature can start with any plan or role, there and back; a dearer plan keeps it.
 * 7. A number is written where the product reads it. A move that a zero would undo is refused, with the reason.
 * 8. Every feature says what it is, and the panel's search can find it in Russian.
 * 5. The columns are Free and the plans on sale, cheapest first.
 */
import {
  ADMIN_GROUP,
  ALL_FEATURES,
  DEFAULT_CONVERSATION_CONFIG,
  DEFAULT_MEME_TALK_CONFIG,
  DEFAULT_PHOTO_TRANSLATE_CONFIG,
  DEFAULT_PHOTO_WORDS_CONFIG,
  DEFAULT_QUICK_LOOKUP_CONFIG,
  DEFAULT_WORD_EXPLAIN_CONFIG,
  PRODUCT_FEATURES,
  TESTER_GROUP,
} from "@polyglot/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_PLAN_CATALOG } from "../plan-catalog.js";
import { type CatalogItem, FEATURE_CATALOG } from "./catalog.js";
import { changeFeature, type FeatureChange } from "./change.js";
import { type CatalogPlan, type CatalogState, keyOf, type ResolvedItem, resolveCatalog } from "./resolve.js";

const configs = {
  extension: DEFAULT_QUICK_LOOKUP_CONFIG,
  photo: DEFAULT_PHOTO_WORDS_CONFIG,
  photoTranslate: DEFAULT_PHOTO_TRANSLATE_CONFIG,
  explain: DEFAULT_WORD_EXPLAIN_CONFIG,
  memes: DEFAULT_MEME_TALK_CONFIG,
  conversation: DEFAULT_CONVERSATION_CONFIG,
};
const plans: CatalogPlan[] = [...DEFAULT_PLAN_CATALOG].reverse();
const change = (name: string, patch: Partial<CatalogPlan>) =>
  plans.map((plan) => (plan.name === name ? { ...plan, ...patch } : plan));
const flat = <T extends { parts?: readonly T[] }>(items: readonly T[]): T[] =>
  items.flatMap((item) => [item, ...flat(item.parts ?? [])]);

const today: CatalogState = { plans, configs, groups: {}, switches: {} };

function find(name: string, from = plans, state: CatalogState = { ...today, plans: from }): ResolvedItem {
  const { sections } = resolveCatalog(FEATURE_CATALOG, state);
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
    const keys = new Set<string>(items.flatMap((item) => keyOf(item) ?? []));
    expect(ALL_FEATURES.filter((key) => !keys.has(key)).sort()).toEqual([...RETIRED, ...PERSONAL].sort());
    expect(new Set(items.map(({ name }) => name)).size).toBe(items.length);
  });

  it("says what each one is, and carries its Russian words for the search", () => {
    for (const { name, about, keywords } of items) {
      expect(about.length, name).toBeGreaterThan(15);
      expect(keywords, name).toMatch(/^[а-яё]+( [а-яё]+)*$/);
    }
    expect(find("Word audio")).toMatchObject({ about: "Hear how a word sounds" });
    expect(find("Word audio").keywords).toContain("озвучка");
  });

  it("shows Free and the plans on sale, cheapest first", () => {
    const { plans: columns } = resolveCatalog(FEATURE_CATALOG, today);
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
    expect(find(name)).toMatchObject({ group: { label: group }, plans: { free, plus } });
  });

  it("follows a change of the plans", () => {
    expect(find("Voice input", change("plus", { features: ["voiceInput"] })).group.label).toBe("Plus");
    expect(find("Grammar check", change("free", { grammarCheckDailyLimit: 0 }))).toMatchObject({
      group: { id: "plus" },
      plans: { free: null },
    });
    expect(find("My mistakes", change("pro", { features: ["mistakes"] })).group.label).toBe("Testers and admins");
  });

  it("shows a piece of a game with a gate of its own", () => {
    expect(find("Explain it to the monster")).toMatchObject({
      group: { id: "free" },
      parts: [{ group: { id: "pro" }, plans: { pro: { count: 150, per: "day" } } }],
    });
  });

  it("says what is off, with the pieces of it and those of a feature elsewhere", () => {
    const state = { ...today, switches: { voiceInput: false } };
    expect(find("Voice input", plans, state)).toMatchObject({ on: false, switchable: true, group: { label: "Pro" } });
    expect(find("Explain it to the monster", plans, state)).toMatchObject({ on: true, parts: [{ on: false }] });
    expect(find("Explain it to the monster", plans, { ...today, switches: { explain: false } })).toMatchObject({
      on: false,
      parts: [{ on: false, switchable: false }],
    });
    expect(find("Own dictionaries")).toMatchObject({ on: true, switchable: false });
    expect(find("Google")).toMatchObject({ id: "google", on: true, switchable: true, movable: false });
  });

  describe("changing it", () => {
    const itemOf = (name: string) => items.find((item) => item.name === name)!;
    const after = (name: string, by: FeatureChange, state = today): CatalogState => {
      const outcome = changeFeature(itemOf(name), by, state);
      if (!outcome.ok) throw new Error(outcome.error);
      return outcome.state;
    };
    const groupOf = (name: string, state: CatalogState) => find(name, state.plans, state).group.id;

    it.each([
      "Word snake",
      "Etymology",
      "Voice input",
      "My mistakes",
      "Kids mode",
    ])("moves %s anywhere and back", (name) => {
      let state = today;
      for (const group of ["free", "plus", "pro", TESTER_GROUP, ADMIN_GROUP, "free"]) {
        state = after(name, { group }, state);
        expect(groupOf(name, state)).toBe(group);
      }
    });

    it("gives a moved feature to every dearer plan, the internal one too, and touches no other feature", () => {
      const { plans: next } = after("Word audio", { group: "plus" });
      const having = next.filter(({ features }) => features.includes("pronunciation")).map(({ name }) => name);
      expect(having.sort()).toEqual(["plus", "pro", "unlimited"]);
      for (const plan of next) {
        const rest = (features: readonly string[]) => features.filter((key) => key !== "pronunciation").sort();
        expect(rest(plan.features)).toEqual(rest(plans.find(({ name }) => name === plan.name)!.features));
      }
    });

    it("refuses a move that a zero would undo, and takes it with a number", () => {
      expect(changeFeature(itemOf("Mentor"), { group: "free" }, today)).toMatchObject({ ok: false });
      const mentor = after("Mentor", { group: "free", limits: { free: 3 } });
      expect(find("Mentor", mentor.plans, mentor).plans.free).toEqual({ count: 3, per: "day" });
      expect(changeFeature(itemOf("Lesson with a teacher"), { group: "plus" }, today)).toMatchObject({ ok: false });
      const lesson = after("Lesson with a teacher", { group: "plus", limits: { plus: 2 } });
      expect(lesson.configs.conversation.lessonsPerMonth).toEqual({ plus: 2, pro: 8, unlimited: null });
    });

    it("opens and closes videos with their number", () => {
      const open = after("Words from videos", { group: "free", limits: { free: 1 } });
      expect(open.plans.find(({ name }) => name === "free")).toMatchObject({ videoLimit: 1, videoWindow: "monthly" });
      const closed = after("Words from videos", { limits: { free: 0 } }, open);
      expect(closed.plans.find(({ name }) => name === "free")).toMatchObject({ videoLimit: 0, videoWindow: "none" });
    });

    it.each([
      ["Translation card", { group: "plus" }],
      ["Translation card", { limits: { free: 0 } }],
      ["Word snake", { limits: { free: 3 } }],
      ["Word snake", { group: "gold" }],
      ["Words from a photo", { limits: { gold: 3 } }],
      ["Word packs", { group: "free" }],
    ])("refuses %s with %j", (name, by) => {
      expect(changeFeature(itemOf(name), by, today).ok).toBe(false);
    });
  });
});
