import type { GoalLevel } from "./types";

export type WelcomeStep = "languages" | "level" | "feed" | "snake" | "run" | "done";

/** The numbered steps. `run`: only English has phrases to run by. */
export const welcomeSteps = (run: boolean): readonly WelcomeStep[] =>
  run ? ["languages", "level", "feed", "snake", "run"] : ["languages", "level", "feed", "snake"];

/** Said in words a newcomer knows: few can name their level in letters. */
export const LEVEL_ANSWERS: readonly { level: GoalLevel; label: string }[] = [
  { level: "A1", label: "web.welcome.level.A1" },
  { level: "A2", label: "web.welcome.level.A2" },
  { level: "B1", label: "web.welcome.level.B1" },
  { level: "B2", label: "web.welcome.level.B2" },
  { level: "C1", label: "web.welcome.level.C1" },
];

// `savedStep` is the bot's `users.onboarding_step` (1 native, 2 languages, 3 demo): the games are the web's "demo". The
// level is not saved as a step of its own, the bot asks for it inside its languages step.
export function resumeStep(savedStep: number, learningLangs: readonly string[]): "languages" | "feed" {
  return savedStep >= 3 && learningLangs.length > 0 ? "feed" : "languages";
}

/** The first language of the device that we know: "pt-BR" is "pt". */
export function guessNative(deviceLangs: readonly string[], supported: readonly string[]): string | undefined {
  return deviceLangs.map((tag) => tag.toLowerCase().split("-")[0] ?? "").find((code) => supported.includes(code));
}

/** Someone brought by a friend's word learns its language: no need to ask. Null when that is their own, or unknown. */
export function languageOfWord(wordLang: string | null, nativeLang: string, supported: string[]): string | null {
  return wordLang !== null && wordLang !== nativeLang && supported.includes(wordLang) ? wordLang : null;
}
