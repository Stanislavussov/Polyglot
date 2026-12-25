/** What a demo word's card says in one language. */
export interface DemoWordText {
  text: string;
  synonyms: string[];
  /** What the word means, in short, and a note on how it is used. */
  meaning: string;
  explanation: string;
  /** The word's own example sentences, in the same order. */
  examples: string[];
}

export interface DemoWordSense {
  anchor: string;
  /** Per language: the meaning explained in it, and the word for that meaning. */
  labels: Record<string, string>;
  words: Record<string, string>;
}

export interface DemoWordContent {
  examples: string[];
  synonyms: string[];
  /** Empty when there is no other meaning to choose; else the card's own comes first. */
  senses: DemoWordSense[];
  /** Every supported language but the word's own. */
  langs: Record<string, DemoWordText>;
}

/** A demo word of the web onboarding with its whole card written ahead, so the learner never waits for the AI. */
export interface OnboardingDemoWord {
  sourceLang: string;
  headword: string;
  emoji: string;
  inputType: "word" | "phrase";
  content: DemoWordContent;
}

export interface OnboardingDemoWordRepository {
  /** In the order they are shown within a language. */
  listByLangs(sourceLangs: readonly string[]): Promise<OnboardingDemoWord[]>;
}
