import {
  planFeatureAccessRepository,
  rateLimitPlanRepository,
  settingsAdapter,
  systemSettingsRepository,
} from "@polyglot/adapter-db";
import { featureChangeSchema } from "@polyglot/admin-contracts";
import { DEFAULT_FEATURE_SWITCHES, type FeatureGroups, type FeatureSwitches } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { type CatalogItem, FEATURE_CATALOG } from "../feature-catalog/catalog.js";
import { changeFeature } from "../feature-catalog/change.js";
import { type CatalogConfigs, type CatalogState, resolveCatalog } from "../feature-catalog/resolve.js";
import { requireRole } from "../plugins/auth.js";

type PlanRow = Awaited<ReturnType<typeof rateLimitPlanRepository.findAll>>[number];
type State = Omit<CatalogState, "plans"> & { plans: (PlanRow & { features: readonly string[] })[] };

async function loadState(): Promise<State> {
  const [plans, groups, switches, extension, photo, photoTranslate, explain, memes, conversation] = await Promise.all([
    rateLimitPlanRepository.findAll(),
    // As stored: the settings adapter answers with the switched-off ones closed, and that must not be written back.
    systemSettingsRepository.get<FeatureGroups>("feature_groups"),
    systemSettingsRepository.get<FeatureSwitches>("feature_switches"),
    settingsAdapter.getQuickLookupConfig(),
    settingsAdapter.getPhotoWordsConfig(),
    settingsAdapter.getPhotoTranslateConfig(),
    settingsAdapter.getWordExplainConfig(),
    settingsAdapter.getMemeTalkConfig(),
    settingsAdapter.getConversationConfig(),
  ]);
  const withFeatures = await Promise.all(
    plans.map(async (plan) => ({
      ...plan,
      features: await planFeatureAccessRepository.findFeaturesForPlan(plan.name),
    })),
  );
  return {
    plans: withFeatures,
    groups: groups ?? {},
    switches: { ...DEFAULT_FEATURE_SWITCHES, ...switches },
    configs: { extension, photo, photoTranslate, explain, memes, conversation },
  };
}

const SETTING: Record<keyof CatalogConfigs, { key: string; tables: readonly string[] }> = {
  extension: { key: "quick_lookup", tables: ["dailyByPlan"] },
  photo: { key: "photo_words", tables: ["dailyByPlan"] },
  photoTranslate: { key: "photo_translate", tables: ["dailyByPlan"] },
  explain: { key: "word_explain", tables: ["dailyByPlan"] },
  memes: { key: "meme_talk", tables: ["dailyByPlan"] },
  conversation: { key: "conversation", tables: ["minutesPerMonth", "lessonsPerMonth"] },
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only what the change touched is written: the rest may be edited on other pages at the same time. */
async function saveState(before: State, after: CatalogState): Promise<void> {
  for (const plan of before.plans) {
    const next = after.plans.find(({ name }) => name === plan.name);
    if (!next || same(plan, next)) continue;
    const { features, ...numbers } = next;
    const { features: had, ...row } = plan;
    if (!same(row, numbers)) await rateLimitPlanRepository.upsert({ ...row, ...numbers });
    if (!same(had, features)) await planFeatureAccessRepository.setFeaturesForPlan(plan.name, [...features]);
  }
  for (const name of Object.keys(SETTING) as (keyof CatalogConfigs)[]) {
    if (same(before.configs[name], after.configs[name])) continue;
    const { key, tables } = SETTING[name];
    const stored = await systemSettingsRepository.get<Record<string, unknown>>(key);
    const changed = Object.fromEntries(Object.entries(after.configs[name]).filter(([table]) => tables.includes(table)));
    await systemSettingsRepository.set(key, { ...stored, ...changed });
  }
  if (!same(before.groups, after.groups)) await systemSettingsRepository.set("feature_groups", after.groups);
  if (!same(before.switches, after.switches)) await systemSettingsRepository.set("feature_switches", after.switches);
}

const ITEMS = new Map<string, CatalogItem>(
  FEATURE_CATALOG.flatMap(({ items }) => items).flatMap((item) => {
    const id = item.signIn ?? item.feature;
    return id ? [[id, item]] : [];
  }),
);

export async function featureCatalogRoutes(app: FastifyInstance) {
  app.get("/feature-catalog", async () => resolveCatalog(FEATURE_CATALOG, await loadState()));

  app.put<{ Params: { id: string } }>(
    "/feature-catalog/:id",
    { preHandler: requireRole("superadmin") },
    async (request, reply) => {
      const item = ITEMS.get(request.params.id);
      if (!item) return reply.status(404).send({ error: "There is no such feature" });
      const body = featureChangeSchema.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ error: "A number is a whole number, 0 or more" });
      const before = await loadState();
      const outcome = changeFeature(item, body.data, before);
      if (!outcome.ok) return reply.status(409).send({ error: outcome.error });
      await saveState(before, outcome.state);
      return resolveCatalog(FEATURE_CATALOG, await loadState());
    },
  );
}
