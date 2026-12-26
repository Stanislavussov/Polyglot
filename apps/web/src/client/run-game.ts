import {
  phrasesFor,
  RUN_LEVELS,
  RUN_TOPICS,
  type RunLevel,
  type RunPhrase,
  type RunTopic,
} from "@polyglot/core/run-phrases";
import { gameLevel } from "../lib/game-level";
import type { PlayedPhrase } from "../lib/learn-types";
import type { RunHud, RunResult } from "../lib/phrase-run/hud";
import { buy, FIRST_BAG, type ShopItem, spend } from "../lib/phrase-run/shop";
import { shownPhrase } from "../lib/phrase-run/shown";
import type { GameBooks, GameSound, GameSounds, RunOptions } from "./game-ports";
import type { Language } from "./language";
import type { DeviceStorage } from "./ports";
import type { Practice } from "./practice";
import { createRunField, type FieldState, type RunFieldPorts, type StagedRun } from "./run-field";
import { loadRun, type RunSettings, remembered, saveRun } from "./run-store";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

/** Two views of nature follow each city, so this many places on is the next city. */
const PLACES_PER_RUN = 4;

export interface RunState extends FieldState {
  phase: "intro" | "running" | "done" | "failed";
  saved: RunSettings;
  /** Counts the runs of this visit: each is drawn on a surface of its own. */
  game: number;
  phrases: readonly RunPhrase[];
  /** Finished in this run, by id. */
  finished: ReadonlySet<string>;
  result: RunResult | null;
  /** The last run had more right words than any before it at its level. */
  record: boolean;
}

interface RunPorts extends RunFieldPorts {
  gameBooks: Pick<GameBooks, "phrases">;
  gameSounds: GameSounds;
  language: Pick<Language, "code">;
  practice: Pick<Practice, "step">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}

export interface RunGame extends StagedRun, Store<RunState> {
  get: () => RunState;
  leave: () => void;
  /** The game is in English: nobody else can play it. */
  isLearnt: () => boolean;
  level: () => RunLevel;
  calm: () => boolean;
  topics: () => RunTopic[];
  /** Paid for and out of the shop's sight: say where they are. Not of the one everybody begins with. */
  lifeKept: () => boolean;
  pickTopics: (topics: readonly RunTopic[]) => void;
  pickLevel: (level: RunLevel) => void;
  setCalm: (calm: boolean) => void;
  setThreeLives: (threeLives: boolean) => void;
  setVoice: (voice: boolean) => void;
  purchase: (item: ShopItem) => void;
  /** Call inside a tap: a phone lets sound out only from there. */
  begin: () => Promise<void>;
  listen: (phraseId: string) => void;
  /** The phrases of the last run. */
  missed: () => PlayedPhrase[];
  right: () => PlayedPhrase[];
  stop: () => void;
}

/** "Run by the phrase" around the run itself: what it is given, what it brings, and what is kept for the next one. */
export function createRunGame(ports: RunPorts): RunGame {
  const { gameBooks, gameSounds, language, look, practice, settings, storage } = ports;
  const store = createStore<RunState>({
    phase: "intro",
    saved: loadRun(storage),
    game: 0,
    hud: null,
    paused: false,
    phrases: [],
    finished: new Set(),
    result: null,
    record: false,
  });
  const { get, set, subscribe } = store;
  let sound: GameSound | null = null;
  let dealt: Omit<RunOptions, "monster" | "still"> | null = null;

  const chosen = () => settings.get().settings;
  const languages = () => chosen()?.learningLangs ?? [];
  const level = () => get().saved.level ?? gameLevel(RUN_LEVELS, chosen()?.levels?.en);
  const calm = () => get().saved.calm ?? look.deviceIsCalm();
  const topics = () => RUN_TOPICS.filter((topic) => !get().saved.skipped.includes(topic));
  const hintLang = () => chosen()?.nativeLang ?? language.code();

  function change(patch: Partial<RunSettings>): void {
    const saved = { ...get().saved, ...patch };
    set({ saved });
    saveRun(storage, saved);
  }

  const played = (phrase: RunPhrase) => shownPhrase(phrase, hintLang());

  function fail(): void {
    sound?.hush();
    set({ phase: "failed" });
  }

  function onHud(hud: RunHud): void {
    const { note } = get().hud ?? {};
    const tip = hud.note === "stackAgain" ? "stackTips" : hud.note === "dash" ? "dashTips" : null;
    if (tip && hud.note !== note) change({ [tip]: Math.max(0, get().saved[tip] - 1) });
  }

  function onEnd(result: RunResult): void {
    const { best } = get().saved;
    const record = result.right > (best[level()] ?? 0);
    if (record) change({ best: { ...best, [level()]: result.right } });
    set({ record, result, phase: "done" });
    practice.step("run", "finished");
  }

  const { stop: closeField, ...field } = createRunField(ports, store, {
    dealt: () => dealt,
    onDrawn() {
      // Counted only now: a run that never opened must not use up the lessons of the first one.
      change({ taught: true, runs: get().saved.runs + 1 });
      practice.step("run", "started");
    },
    onFailed: fail,
  });

  return {
    ...field,
    get,
    subscribe,
    isLearnt: () => languages().includes("en"),
    level,
    calm,
    topics,
    hintLang,
    lifeKept: () => !get().saved.threeLives && get().saved.bag.life > FIRST_BAG.life,
    pickTopics: (picked) => change({ skipped: RUN_TOPICS.filter((topic) => !picked.includes(topic)) }),
    pickLevel: (picked) => change({ level: picked }),
    setCalm: (on) => change({ calm: on }),
    setThreeLives: (threeLives) => change({ threeLives }),
    setVoice: (voice) => change({ voice }),
    soundOn: () => get().saved.sound,
    hints: () => get().saved.bag.hint,
    turnSound(on) {
      change({ sound: on });
      sound?.turn(on);
    },
    purchase(item) {
      const { coins, bag, trail } = get().saved;
      const after = buy({ coins, bag, trail }, item);
      if (after) change(after);
    },
    async begin() {
      const { saved } = get();
      sound?.close();
      // Before the first wait: a phone lets sound out only from inside the tap.
      sound = gameSounds.open("run", { speaks: saved.voice, on: saved.sound });
      let phrases: readonly RunPhrase[];
      try {
        phrases = phrasesFor(await gameBooks.phrases(), level(), topics());
      } catch {
        fail();
        return;
      }
      dealt = {
        calm: calm(),
        teach: !saved.taught,
        threeLives: saved.threeLives,
        stackTips: saved.stackTips,
        dashTips: saved.dashTips,
        start: saved.runs * PLACES_PER_RUN,
        met: saved.met,
        missed: saved.missed,
        spare: saved.bag.life > 0,
        shield: saved.bag.shield > 0,
        trail: saved.trail,
        languages: languages(),
        phrases,
        sound,
        onHud,
        onEnd,
        onMet(phraseId, right) {
          // At once, not at the end: a run left halfway counts too.
          set({ finished: new Set([...get().finished, phraseId]) });
          change(remembered(get().saved, phraseId, right));
        },
        onCoins: (count) => change({ coins: get().saved.coins + count }),
        onSpend: (item) => change({ bag: spend(get().saved.bag, item) }),
      };
      set({ phrases, finished: new Set(), game: get().game + 1, phase: "running" });
    },
    leave() {
      sound?.hush();
      set({ phase: "intro" });
    },
    listen: (phraseId) => sound?.sayNow(phraseId),
    missed: () => get().result?.missed.map(played) ?? [],
    right() {
      const { finished, phrases, result } = get();
      const missed = new Set(result?.missed.map(({ id }) => id));
      return result ? phrases.filter(({ id }) => finished.has(id) && !missed.has(id)).map(played) : [];
    },
    stop() {
      closeField();
      sound?.close();
    },
  };
}
