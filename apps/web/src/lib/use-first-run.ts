import { phrasesFor, RUN_LEVELS, type RunPhrase } from "@polyglot/core/run-phrases";
import { computed, onScopeDispose, type Ref, ref, shallowRef, watch } from "vue";
import { gameLevel } from "./game-level";
import { loadPart } from "./load-part";
import { SHORT_RUN } from "./phrase-run/run";
import { RunSound } from "./phrase-run/sound";
import { loadRun, remembered, saveRun } from "./phrase-run/store";
import type { GoalLevel } from "./types";

/**
 * The run in onboarding: three phrases, one for each movement it teaches. What is met, learned and gathered in it counts
 * for the real one (phrase-run/store.ts), so nobody is taught twice.
 */
export function useFirstRun(soundOn: Ref<boolean>, level: () => GoalLevel | undefined) {
  const phase = ref<"intro" | "running" | "over" | "failed">("intro");
  const phrases = shallowRef<readonly RunPhrase[]>([]);
  const sound = shallowRef<RunSound | null>(null);
  const pace = shallowRef(paceOf());
  /** By id: whether it was right the first time. */
  const answers = shallowRef<ReadonlyMap<string, boolean>>(new Map());

  function paceOf() {
    const { calm, taught, stackTips, met, missed, trail } = loadRun();
    return {
      calm: calm ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      teach: !taught,
      short: true,
      threeLives: false,
      stackTips,
      // Three gates are too few for a shortcut on top of the three movements.
      dashTips: 0,
      start: 0,
      met,
      missed,
      spare: false,
      shield: false,
      trail,
    };
  }

  async function begin(): Promise<void> {
    sound.value?.close();
    // Before the first wait: a phone lets sound out only from inside the tap.
    sound.value = new RunSound(true, soundOn.value);
    pace.value = paceOf();
    answers.value = new Map();
    try {
      const all = (await loadPart("run-phrases", () => import("@polyglot/core/run-phrases.json")))
        .default as unknown as readonly RunPhrase[];
      // Whole sentences alone: an idiom needs more than a first look.
      phrases.value = phrasesFor(all, gameLevel(RUN_LEVELS, level()), ["sentence"]);
      phase.value = "running";
    } catch {
      fail();
    }
  }

  function met(phraseId: string, right: boolean): void {
    if (!answers.value.has(phraseId)) answers.value = new Map(answers.value).set(phraseId, right);
    const saved = loadRun();
    saveRun({ ...saved, ...remembered(saved, phraseId, answers.value.get(phraseId) ?? right) });
  }

  function earn(coins: number): void {
    const saved = loadRun();
    saveRun({ ...saved, coins: saved.coins + coins });
  }

  /** Only a finished run has taught every movement. */
  function end(): void {
    const saved = loadRun();
    saveRun({ ...saved, taught: true, runs: saved.runs + 1 });
    phase.value = "over";
  }

  function fail(): void {
    sound.value?.hush();
    phase.value = "failed";
  }

  watch(
    soundOn,
    (on) => {
      sound.value?.turn(on);
      // Still inside the press: the context made in silence may be asleep on iOS.
      if (on) sound.value?.wake();
    },
    { flush: "sync" },
  );
  onScopeDispose(() => sound.value?.close());

  const played = computed(() => {
    const of = (right: boolean) => phrases.value.filter(({ id }) => answers.value.get(id) === right);
    return { missed: of(false), right: of(true) };
  });

  return {
    begin,
    earn,
    end,
    fail,
    /** The last phrase is answered: the run only says goodbye now. */
    lastMet: computed(() => answers.value.size >= SHORT_RUN),
    listen: (phraseId: string): void => sound.value?.sayNow(phraseId),
    met,
    pace,
    phase,
    phrases,
    played,
    /** Left half-way by "Back", it opens from its beginning the next time. */
    reset: (): void => {
      phase.value = "intro";
      answers.value = new Map();
    },
    sound,
  };
}
