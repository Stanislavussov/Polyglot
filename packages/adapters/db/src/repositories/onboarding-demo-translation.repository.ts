import type { OnboardingDemoTranslation, OnboardingDemoTranslationRepository } from "@polyglot/core";
import { inArray } from "drizzle-orm";
import { getDb } from "../connection.js";
import { onboardingDemoTranslations } from "../schema.js";

export const onboardingDemoTranslationRepository: OnboardingDemoTranslationRepository = {
  async listByLangs(sourceLangs: readonly string[]): Promise<OnboardingDemoTranslation[]> {
    if (sourceLangs.length === 0) return [];
    return getDb()
      .select()
      .from(onboardingDemoTranslations)
      .where(inArray(onboardingDemoTranslations.sourceLang, [...sourceLangs]));
  },
};
