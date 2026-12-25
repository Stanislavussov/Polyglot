import type { TranslateResult } from "./types";

export type WelcomeStep = "native" | "languages" | "levels" | "demo" | "done";

const NUMBERED: readonly WelcomeStep[] = ["native", "languages", "levels", "demo"];
export const WELCOME_STEP_COUNT = NUMBERED.length;

// More chips than this turned the demo into a wall of words with up to four learning languages.
export const DEMO_WORD_LIMIT = 6;

// "levels" is not saved as a step of its own: the bot asks for the level inside its languages step.
// `savedStep` is the bot's `users.onboarding_step` (1 native, 2 languages, 3 demo).
export function resumeStep(savedStep: number, learningLangs: string[]): Exclude<WelcomeStep, "levels" | "done"> {
  if (savedStep >= 3 && learningLangs.length > 0) return "demo";
  if (savedStep >= 2) return "languages";
  return "native";
}

/** Someone brought by a friend's word learns its language: no need to ask. Null when that is their own, or unknown. */
export function languageOfWord(wordLang: string | null, nativeLang: string, supported: string[]): string | null {
  return wordLang !== null && wordLang !== nativeLang && supported.includes(wordLang) ? wordLang : null;
}

export function stepNumber(step: WelcomeStep): number {
  return step === "done" ? WELCOME_STEP_COUNT : NUMBERED.indexOf(step) + 1;
}

export interface DemoWord {
  lang: string;
  word: string;
}

/** By language too: "no" and "si" are words of more than one language. */
export function findDemoCard<T extends Pick<TranslateResult, "sourceLang" | "original">>(
  cards: readonly T[],
  item: DemoWord | null,
): T | null {
  return cards.find((card) => card.sourceLang === item?.lang && card.original === item.word) ?? null;
}

export function demoWords(hookWords: Record<string, string[]>): DemoWord[] {
  const lists = Object.entries(hookWords);
  const longest = Math.max(0, ...lists.map(([, words]) => words.length));
  const seen = new Set<string>();
  const picked: DemoWord[] = [];
  for (let i = 0; i < longest; i++) {
    for (const [lang, words] of lists) {
      const word = words[i];
      if (word === undefined || seen.has(word.toLowerCase())) continue;
      seen.add(word.toLowerCase());
      picked.push({ lang, word });
      if (picked.length === DEMO_WORD_LIMIT) return picked;
    }
  }
  return picked;
}
