import { phrasesFor, RUN_LEVELS, type RunPhrase } from "@polyglot/core/run-phrases";
import { gameLevel } from "../lib/game-level";
import type { PlayedPhrase } from "../lib/learn-types";
import { SHORT_RUN } from "../lib/phrase-run/run";
import { shownPhrase } from "../lib/phrase-run/shown";
import type { GoalLevel } from "../lib/types";
import type { GameBooks, GameSound, GameSounds, RunOptions } from "./game-ports";
import type { DeviceStorage } from "./ports";
import { createRunField, type FieldState, type RunFieldPorts, type StagedRun } from "./run-field";
import { loadRun, type RunSettings, remembered, saveRun } from "./run-store";
import { createStore, type OwnStore, type Store } from "./store";

export interface FirstRunState extends FieldState {
  phase: "intro" | "running" | "over" | "failed";
  phrases: readonly RunPhrase[];
  /** By id: whether it was right the first time. */
  answers: ReadonlyMap<string, boolean>;
}

/**
 * The run in onboarding: three phrases, one for each movement it teaches. What is met, learned and gathered in it counts
 * for the real one (run-store.ts), so nobody is taught twice.
 */
export interface FirstRun extends StagedRun, Store<FirstRunState> {
  get: () => FirstRunState;
  /** Call inside a tap: a phone lets sound out only from there. */
  begin: () => Promise<void>;
  /** The last phrase is answered: the run only says goodbye now. */
  lastMet: () => boolean;
  listen: (phraseId: string) => void;
  missed: () => PlayedPhrase[];
  right: () => PlayedPhrase[];
  /** Left half-way by "Back", it opens from its beginning the next time. */
  reset: () => void;
  stop: () => void;
}

interface FirstRunPorts extends RunFieldPorts {
  gameBooks: Pick<GameBooks, "phrases">;
  gameSounds: GameSounds;
  storage: DeviceStorage;
}

/** `sounds`: the one switch of all the games of these steps. */
export function createFirstRun(
  ports: FirstRunPorts,
  {
    sounds,
    level,
    languages,
    hintLang,
  }: {
    sounds: OwnStore<{ voice: boolean }>;
    level: () => GoalLevel | undefined;
    languages: () => readonly string[];
    hintLang: () => string;
  },
): FirstRun {
  const { gameBooks, gameSounds, look, storage } = ports;
  const fresh = { phase: "intro", answers: new Map() } as const;
  const store = createStore<FirstRunState>({ ...fresh, hud: null, paused: false, phrases: [] });
  const { get, set, subscribe } = store;
  let sound: GameSound | null = null;
  let dealt: Omit<RunOptions, "monster" | "still"> | null = null;

  const change = (patch: (saved: RunSettings) => Partial<RunSettings>): void => {
    const saved = loadRun(storage);
    saveRun(storage, { ...saved, ...patch(saved) });
  };

  function fail(): void {
    sound?.hush();
    set({ phase: "failed" });
  }

  function onMet(phraseId: string, right: boolean): void {
    const { answers } = get();
    const first = answers.get(phraseId) ?? right;
    // Kept first: whoever hears of the last answer finds it stored.
    change((saved) => remembered(saved, phraseId, first));
    if (!answers.has(phraseId)) set({ answers: new Map(answers).set(phraseId, right) });
  }

  const { stop: closeField, ...field } = createRunField(ports, store, { dealt: () => dealt, onFailed: fail });

  let wasOn = sounds.get().voice;
  const leaveSounds = sounds.subscribe(() => {
    const { voice: isOn } = sounds.get();
    if (isOn === wasOn) return;
    wasOn = isOn;
    sound?.turn(isOn);
    // Still inside the press: the sound made in silence may be asleep on iOS.
    if (isOn) sound?.wake();
  });

  const answered = (right: boolean): PlayedPhrase[] => {
    const { answers, phrases } = get();
    return phrases.filter(({ id }) => answers.get(id) === right).map((phrase) => shownPhrase(phrase, hintLang()));
  };

  return {
    ...field,
    get,
    subscribe,
    hintLang,
    soundOn: () => sounds.get().voice,
    turnSound: (on) => sounds.set({ voice: on }),
    hints: () => 0,
    async begin() {
      sound?.close();
      // Before the first wait: a phone lets sound out only from inside the tap.
      sound = gameSounds.open("run", { speaks: true, on: sounds.get().voice });
      const { calm, taught, stackTips, met, missed, trail } = loadRun(storage);
      set({ answers: new Map() });
      try {
        // Whole sentences alone: an idiom needs more than a first look.
        const phrases = phrasesFor(await gameBooks.phrases(), gameLevel(RUN_LEVELS, level()), ["sentence"]);
        dealt = {
          calm: calm ?? look.deviceIsCalm(),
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
          languages: languages(),
          phrases,
          sound,
          onHud: () => undefined,
          onMet,
          onCoins: (coins) => change((saved) => ({ coins: saved.coins + coins })),
          onSpend: () => undefined,
          onEnd() {
            // Only a finished run has taught every movement.
            change(({ runs }) => ({ taught: true, runs: runs + 1 }));
            set({ phase: "over" });
          },
        };
        set({ phrases, phase: "running" });
      } catch {
        fail();
      }
    },
    lastMet: () => get().answers.size >= SHORT_RUN,
    listen: (phraseId) => sound?.sayNow(phraseId),
    missed: () => answered(false),
    right: () => answered(true),
    reset: () => set(fresh),
    stop() {
      leaveSounds();
      closeField();
      sound?.close();
    },
  };
}
