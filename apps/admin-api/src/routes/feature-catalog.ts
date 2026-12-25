import { planFeatureAccessRepository, rateLimitPlanRepository, settingsAdapter } from "@polyglot/adapter-db";
import type { FastifyInstance } from "fastify";
import { FEATURE_CATALOG } from "../feature-catalog/catalog.js";
import { resolveCatalog } from "../feature-catalog/resolve.js";

export async function featureCatalogRoutes(app: FastifyInstance) {
  app.get("/feature-catalog", async () => {
    const [plans, extension, photo, explain, conversation] = await Promise.all([
      rateLimitPlanRepository.findAll(),
      settingsAdapter.getQuickLookupConfig(),
      settingsAdapter.getPhotoWordsConfig(),
      settingsAdapter.getWordExplainConfig(),
      settingsAdapter.getConversationConfig(),
    ]);
    const withFeatures = await Promise.all(
      plans.map(async (plan) => ({
        ...plan,
        features: await planFeatureAccessRepository.findFeaturesForPlan(plan.name),
      })),
    );
    return resolveCatalog(FEATURE_CATALOG, withFeatures, { extension, photo, explain, conversation });
  });
}
