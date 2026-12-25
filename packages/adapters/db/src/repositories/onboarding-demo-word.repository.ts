import type { OnboardingDemoWord, OnboardingDemoWordRepository } from "@polyglot/core";
import { asc, inArray } from "drizzle-orm";
import { getDb } from "../connection.js";
import { onboardingDemoWords } from "../schema.js";

export const onboardingDemoWordRepository: OnboardingDemoWordRepository = {
  async listByLangs(sourceLangs: readonly string[]): Promise<OnboardingDemoWord[]> {
    if (sourceLangs.length === 0) return [];
    return getDb()
      .select()
      .from(onboardingDemoWords)
      .where(inArray(onboardingDemoWords.sourceLang, [...sourceLangs]))
      .orderBy(asc(onboardingDemoWords.sourceLang), asc(onboardingDemoWords.position));
  },
};
