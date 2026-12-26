/**
 * Spec — changing a feature from the admin panel.
 * 1. Only the superadmin may. A refused change writes nothing.
 * 2. Only what changed is written: the plan's other columns, the setting's other keys and the other features stay.
 */
import {
  DEFAULT_CONVERSATION_CONFIG,
  DEFAULT_MEME_TALK_CONFIG,
  DEFAULT_PHOTO_TRANSLATE_CONFIG,
  DEFAULT_PHOTO_WORDS_CONFIG,
  DEFAULT_QUICK_LOOKUP_CONFIG,
  DEFAULT_WORD_EXPLAIN_CONFIG,
} from "@polyglot/core";
import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  plans: [] as Record<string, unknown>[],
  features: {} as Record<string, string[]>,
  settings: {} as Record<string, Record<string, unknown>>,
  writes: [] as string[],
}));

vi.mock("@polyglot/adapter-db", () => ({
  rateLimitPlanRepository: {
    findAll: async () => db.plans,
    findByName: vi.fn(),
    upsert: async (plan: Record<string, unknown>) => {
      db.writes.push(`plan:${plan.name}`);
      db.plans = db.plans.map((row) => (row.name === plan.name ? plan : row));
    },
  },
  planFeatureAccessRepository: {
    findFeaturesForPlan: async (name: string) => db.features[name] ?? [],
    setFeaturesForPlan: async (name: string, features: string[]) => {
      db.writes.push(`features:${name}`);
      db.features[name] = features;
    },
  },
  systemSettingsRepository: {
    get: async (key: string) => db.settings[key] ?? null,
    set: async (key: string, value: Record<string, unknown>) => {
      db.writes.push(`setting:${key}`);
      db.settings[key] = value;
    },
  },
  settingsAdapter: {
    getQuickLookupConfig: async () => DEFAULT_QUICK_LOOKUP_CONFIG,
    getPhotoWordsConfig: async () => ({ ...DEFAULT_PHOTO_WORDS_CONFIG, ...db.settings.photo_words }),
    getPhotoTranslateConfig: async () => DEFAULT_PHOTO_TRANSLATE_CONFIG,
    getWordExplainConfig: async () => DEFAULT_WORD_EXPLAIN_CONFIG,
    getMemeTalkConfig: async () => DEFAULT_MEME_TALK_CONFIG,
    getConversationConfig: async () => DEFAULT_CONVERSATION_CONFIG,
  },
}));

const { DEFAULT_PLAN_CATALOG } = await import("../plan-catalog.js");
const { featureCatalogRoutes } = await import("./feature-catalog.js");

async function change(id: string, payload: object, role = "superadmin") {
  const app = Fastify();
  app.decorateRequest("jwtVerify", async () => undefined);
  app.addHook("preHandler", async (request) => {
    request.adminUser = { adminId: 1, email: "admin@example.com", role };
  });
  await app.register(featureCatalogRoutes);
  return app.inject({ method: "PUT", url: `/feature-catalog/${id}`, payload });
}

beforeEach(() => {
  db.plans = DEFAULT_PLAN_CATALOG.map(({ features: _features, ...plan }) => ({ ...plan, aiModelId: "model-1" }));
  db.features = Object.fromEntries(DEFAULT_PLAN_CATALOG.map(({ name, features }) => [name, [...features]]));
  db.settings = {};
  db.writes = [];
});

describe("PUT /feature-catalog/:id", () => {
  it("moves a game and answers with the new list", async () => {
    db.settings.feature_groups = { feed: "pro" };
    const res = await change("snake", { group: "plus" });
    expect(res.statusCode).toBe(200);
    expect(db.settings.feature_groups).toEqual({ feed: "pro", snake: "plus" });
    expect(db.writes).toEqual(["setting:feature_groups"]);
    const items = res.json().sections.flatMap(({ items }: { items: { id: string; group: object }[] }) => items);
    expect(items.find(({ id }: { id: string }) => id === "snake").group).toEqual({ id: "plus", label: "Plus" });
  });

  it("gives a sold feature to a cheaper plan with a number, and keeps the plan's model", async () => {
    expect((await change("mentor", { group: "free", limits: { free: 3 } })).statusCode).toBe(200);
    expect(db.writes).toEqual(expect.arrayContaining(["plan:free", "features:free"]));
    expect(db.features.free).toEqual(["mentor"]);
    expect(db.plans.find(({ name }) => name === "free")).toMatchObject({ mentorDailyLimit: 3, aiModelId: "model-1" });
    expect(db.writes.filter((write) => write.startsWith("plan:"))).toEqual(["plan:free"]);
  });

  it("writes a number kept in a setting beside the setting's own keys", async () => {
    db.settings.photo_words = { modelId: "chosen" };
    expect((await change("photo", { limits: { free: 9 } })).statusCode).toBe(200);
    expect(db.settings.photo_words).toEqual({
      modelId: "chosen",
      dailyByPlan: { ...DEFAULT_PHOTO_WORDS_CONFIG.dailyByPlan, free: 9 },
    });
  });

  it("switches a feature off and on, and it keeps its plan", async () => {
    db.settings.feature_groups = { snake: "plus" };
    const itemsOf = (res: { json(): { sections: { items: { id: string }[] }[] } }) =>
      res.json().sections.flatMap(({ items }) => items);
    const off = await change("snake", { on: false });
    expect(db.settings.feature_switches).toMatchObject({ snake: false });
    expect(db.writes).toEqual(["setting:feature_switches"]);
    expect(itemsOf(off).find(({ id }) => id === "snake")).toMatchObject({ on: false, group: { id: "plus" } });
    const on = await change("snake", { on: true });
    expect(itemsOf(on).find(({ id }) => id === "snake")).toMatchObject({ on: true, group: { id: "plus" } });
    expect(db.settings.feature_groups).toEqual({ snake: "plus" });
  });

  it("switches passkeys, which are off until then, and leaves the other switches as they are", async () => {
    db.settings.feature_switches = { snake: false };
    expect((await change("passkey", { on: true })).statusCode).toBe(200);
    expect(db.settings.feature_switches).toEqual({ snake: false, passkey: true });
  });

  it.each([
    ["snake", { on: false }, "viewer", 403],
    ["translation", { on: false }, "superadmin", 409],
    ["passkey", { group: "plus" }, "superadmin", 409],
    ["snake", { group: "plus" }, "viewer", 403],
    ["nothing", { group: "plus" }, "superadmin", 404],
    ["photo", { limits: { free: -1 } }, "superadmin", 400],
    ["mentor", { group: "free" }, "superadmin", 409],
  ])("%s %j as %s answers %i and writes nothing", async (id, payload, role, status) => {
    expect((await change(id, payload, role)).statusCode).toBe(status);
    expect(db.writes).toEqual([]);
  });
});
