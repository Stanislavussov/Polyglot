import { RUN_LEVELS, RUN_TOPICS, type RunLevel, type RunTopic } from "@polyglot/core/run-phrases";

/** How this learner runs. Kept on this device only. */
export interface RunSettings {
  /** Null until chosen: then the level the learner set for English decides. */
  level: RunLevel | null;
  /** Topics turned off, not those left on: a topic added later is then on for everyone. */
  skipped: readonly RunTopic[];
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
  level: null,
  skipped: [],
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
    const skipped = RUN_TOPICS.filter((topic) => saved.skipped.includes(topic));
    return {
      ...saved,
      level: RUN_LEVELS.find((level) => level === saved.level) ?? FIRST.level,
      // Left with every topic off, the next visit opens with all of them, ready to run.
      skipped: skipped.length < RUN_TOPICS.length ? skipped : [],
    };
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
