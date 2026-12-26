import { RUN_LEVELS, RUN_TOPICS, type RunLevel, type RunTopic } from "@polyglot/core/run-phrases";
import { type Bag, FIRST_BAG, TRAILS } from "./shop";

/** How this learner runs. Kept on this device only. */
export interface RunSettings {
  /** Null until chosen: then the level the learner set for English decides. */
  level: RunLevel | null;
  /** Topics turned off, not those left on: a topic added later is then on for everyone. */
  skipped: readonly RunTopic[];
  /** Null until chosen: then the system's wish for less motion decides. */
  calm: boolean | null;
  /** The third mistake ends the run. */
  threeLives: boolean;
  voice: boolean;
  /** Every sound of the run, the host included. */
  sound: boolean;
  /** The most right words in one run, by level. */
  best: Partial<Record<RunLevel, number>>;
  taught: boolean;
  stackTips: number;
  /** How many more times to say that a known word can be dashed to. */
  dashTips: number;
  /** Coins to spend, from every run. */
  coins: number;
  bag: Bag;
  /** How many of the trails are bought; the last one is worn. */
  trail: number;
  /** Runs begun: each starts further along the way, so the views change. */
  runs: number;
  /** Phrases finished in earlier runs, the longest ago first. */
  met: readonly string[];
  /** Those of them that were missed and not right the first time since, the longest ago first. */
  missed: readonly string[];
}

const KEY = "polyglot.run";
export const STACK_TIPS = 4;
const DASH_TIPS = 3;
const FIRST: RunSettings = {
  level: null,
  skipped: [],
  calm: null,
  threeLives: false,
  voice: true,
  sound: true,
  best: {},
  taught: false,
  stackTips: STACK_TIPS,
  dashTips: DASH_TIPS,
  coins: 0,
  bag: FIRST_BAG,
  trail: 0,
  runs: 0,
  met: [],
  missed: [],
};

export function loadRun(): RunSettings {
  try {
    const saved = { ...FIRST, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<RunSettings>) };
    const skipped = RUN_TOPICS.filter((topic) => saved.skipped.includes(topic));
    return {
      ...saved,
      bag: { ...FIRST_BAG, ...saved.bag },
      trail: Math.min(TRAILS.length, saved.trail),
      level: RUN_LEVELS.find((level) => level === saved.level) ?? FIRST.level,
      // Left with every topic off, the next visit opens with all of them, ready to run.
      skipped: skipped.length < RUN_TOPICS.length ? skipped : [],
    };
  } catch {
    return { ...FIRST };
  }
}

/** `right` is the first answer of the run: a phrase that came back a minute later was repeated, not recalled. */
export function remembered(
  { met, missed }: Pick<RunSettings, "met" | "missed">,
  phraseId: string,
  right: boolean,
): Pick<RunSettings, "met" | "missed"> {
  const without = (ids: readonly string[]): string[] => ids.filter((id) => id !== phraseId);
  return { met: [...without(met), phraseId], missed: right ? without(missed) : [...without(missed), phraseId] };
}

export function saveRun(settings: RunSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only means the next visit starts afresh.
  }
}
