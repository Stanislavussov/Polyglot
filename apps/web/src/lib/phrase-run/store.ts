import { RUN_LEVELS, type RunLevel } from "./phrases";

/** How this learner runs. Kept on this device only. */
export interface RunSettings {
  level: RunLevel;
  /** Null until chosen: then the system's wish for less motion decides. */
  calm: boolean | null;
  voice: boolean;
  /** Every sound of the run, the host included. */
  sound: boolean;
  /** The most right words in one run, by level. */
  best: Partial<Record<RunLevel, number>>;
  taught: boolean;
  trainTips: number;
  /** Runs begun: each starts further along the way, so the views change. */
  runs: number;
  /** Phrases finished in earlier runs, the longest ago first. */
  met: readonly string[];
}

const KEY = "polyglot.run";
export const TRAIN_TIPS = 4;
const FIRST: RunSettings = {
  level: "B1",
  calm: null,
  voice: true,
  sound: true,
  best: {},
  taught: false,
  trainTips: TRAIN_TIPS,
  runs: 0,
  met: [],
};

export function loadRun(): RunSettings {
  try {
    const saved = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<RunSettings>) };
    return { ...saved, level: RUN_LEVELS.find((level) => level === saved.level) ?? FIRST.level };
  } catch {
    return { ...FIRST };
  }
}

export function saveRun(settings: RunSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only means the next visit starts afresh.
  }
}
