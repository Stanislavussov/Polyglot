/** A demo word of the web onboarding, translated ahead of time so the learner never waits for the AI. */
export interface OnboardingDemoTranslation {
  sourceLang: string;
  headword: string;
  emoji: string;
  /** Language code → translation, for every supported language but the word's own. */
  translations: Record<string, string>;
}

export interface OnboardingDemoTranslationRepository {
  listByLangs(sourceLangs: readonly string[]): Promise<OnboardingDemoTranslation[]>;
}
