import { RUN_LEVELS, type RunLevel } from "@polyglot/core/run-phrases";
import type { KidsKnowledge as Knowledge } from "../kids-memory";

/** How this learner listens. Kept on this device only. */
export interface RadioSettings {
  /** Null until chosen: then the level the learner set for English decides. */
  level: RunLevel | null;
  sound: boolean;
  /** When each phrase comes back, by its id. */
  known: Knowledge;
}

const KEY = "polyglot.radio";
const FIRST: RadioSettings = { level: null, sound: true, known: {} };

export function loadRadio(): RadioSettings {
  try {
    const saved = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<RadioSettings>) };
    return { ...saved, level: RUN_LEVELS.find((level) => level === saved.level) ?? FIRST.level };
  } catch {
    return { ...FIRST };
  }
}

export function saveRadio(settings: RadioSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only means the next visit starts afresh.
  }
}
