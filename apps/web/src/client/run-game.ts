import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import {
  fullPhrase,
  phrasesFor,
  RUN_LEVELS,
  RUN_TOPICS,
  type RunLevel,
  type RunPhrase,
  type RunTopic,
} from "@polyglot/core/run-phrases";
import { gameLevel } from "../lib/game-level";
import type { PlayedPhrase } from "../lib/learn-types";
import type { RunHud, RunMove, RunResult } from "../lib/phrase-run/hud";
import { buy, FIRST_BAG, type ShopItem, spend } from "../lib/phrase-run/shop";
import type { DrawnRun, GameBooks, GameSound, GameSounds, GameStages, RunOptions, Surface } from "./game-ports";
import type { Language } from "./language";
import type { OwnMonster } from "./own-monster";
import type { DeviceStorage, Look, Presence } from "./ports";
import type { Practice } from "./practice";
import { loadRun, type RunSettings, remembered, saveRun } from "./run-store";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

/** Two views of nature follow each city, so this many places on is the next city. */
const PLACES_PER_RUN = 4;

export interface RunState {
  phase: "intro" | "running" | "done" | "failed";
  saved: RunSettings;
  /** Counts the runs of this visit: each is drawn on a surface of its own. */
  game: number;
  /** Null until the run is drawn. */
  hud: RunHud | null;
  paused: boolean;
  phrases: readonly RunPhrase[];
  /** Finished in this run, by id. */
  finished: ReadonlySet<string>;
  result: RunResult | null;
  /** The last run had more right words than any before it at its level. */
  record: boolean;
}

interface RunPorts {
  gameBooks: Pick<GameBooks, "phrases">;
  gameSounds: GameSounds;
  gameStages: Pick<GameStages, "run">;
  language: Pick<Language, "code">;
  look: Pick<Look, "deviceIsCalm">;
  ownMonster: Pick<OwnMonster, "get">;
  practice: Pick<Practice, "step">;
  presence: Pick<Presence, "here" | "follow">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}

export interface RunGame extends Store<RunState> {
  /** The game is in English: nobody else can play it. */
  isLearnt: () => boolean;
  level: () => RunLevel;
  calm: () => boolean;
  topics: () => RunTopic[];
  /** The language the meaning of a phrase is given in. */
  hintLang: () => string;
  /** Paid for and out of the shop's sight: say where they are. Not of the one everybody begins with. */
  lifeKept: () => boolean;
  pickTopics: (topics: readonly RunTopic[]) => void;
  pickLevel: (level: RunLevel) => void;
  setCalm: (calm: boolean) => void;
  setThreeLives: (threeLives: boolean) => void;
  setVoice: (voice: boolean) => void;
  turnSound: (on: boolean) => void;
  purchase: (item: ShopItem) => void;
  /** Call inside a tap: a phone lets sound out only from there. */
  begin: () => Promise<void>;
  /** The place to draw the begun run on. Resolves once it runs; `putAway` when the place is gone. */
  draw: (surface: Surface) => Promise<void>;
  putAway: () => void;
  move: (move: RunMove) => void;
  /** A word was pointed at. The second time says that the choice is made: no need to wait for the gate. */
  choose: (lane: number) => void;
  hint: () => void;
  pause: () => void;
  resume: () => void;
  leave: () => void;
  listen: (phraseId: string) => void;
  /** The phrases of the last run. */
  missed: () => PlayedPhrase[];
  right: () => PlayedPhrase[];
  stop: () => void;
}

/** "Run by the phrase" around the run itself: what it is given, what it brings, and what is kept for the next one. */
export function createRunGame(ports: RunPorts): RunGame {
  const { gameBooks, gameSounds, gameStages, language, look, ownMonster, practice, presence, settings, storage } =
    ports;
  const { get, set, subscribe } = createStore<RunState>({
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
  let sound: GameSound | null = null;
  let drawn: DrawnRun | null = null;
  /** What the begun run was dealt, whatever is changed on the way. */
  let dealt: Omit<RunOptions, `on${string}` | "monster" | "still" | "sound"> | null = null;
  // Raised when the place to draw on is gone: a run still loading for it must not begin.
  let place = 0;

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

  function played(phrase: RunPhrase): PlayedPhrase {
    const text = phrase.hints[hintLang()];
    return {
      id: phrase.id,
      text: fullPhrase(phrase),
      ...(text ? { meaning: { lang: hintLang(), text } } : {}),
      savable: Boolean(text),
    };
  }

  function fail(): void {
    sound?.hush();
    set({ phase: "failed" });
  }

  function onHud(hud: RunHud): void {
    const { note } = get().hud ?? {};
    const tip = hud.note === "stackAgain" ? "stackTips" : hud.note === "dash" ? "dashTips" : null;
    if (tip && hud.note !== note) change({ [tip]: Math.max(0, get().saved[tip] - 1) });
    set({ hud });
  }

  function onEnd(result: RunResult): void {
    const { best } = get().saved;
    const record = result.right > (best[level()] ?? 0);
    if (record) change({ best: { ...best, [level()]: result.right } });
    set({ record, result, phase: "done" });
    practice.step("run", "finished");
  }

  function pause(): void {
    if (drawn?.pause()) set({ paused: true });
  }
  // Nobody watches a run in a hidden tab.
  const leavePresence = presence.follow((here) => {
    if (!here) pause();
  });

  function putAway(): void {
    place += 1;
    drawn?.dispose();
    drawn = null;
    set({ hud: null, paused: false });
  }

  return {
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
      };
      set({ phrases, finished: new Set(), game: get().game + 1, phase: "running" });
    },
    async draw(surface) {
      if (!dealt || !sound) return;
      const mine = place;
      const isGone = () => mine !== place;
      try {
        const started = await gameStages.run(surface, {
          ...dealt,
          monster: ownMonster.get().monster ?? DEFAULT_MONSTER,
          still: look.deviceIsCalm(),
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
        });
        // Left while the game was loading.
        if (isGone()) return started.dispose();
        drawn = started;
      } catch {
        if (!isGone()) fail();
        return;
      }
      // Counted only now: a run that never opened must not use up the lessons of the first one.
      change({ taught: true, runs: get().saved.runs + 1 });
      practice.step("run", "started");
      if (!presence.here()) pause();
    },
    putAway,
    move: (move) => drawn?.move(move),
    choose(lane) {
      if (get().hud?.lane === lane) drawn?.move("jump");
      else drawn?.steer(lane);
    },
    hint: () => drawn?.hint(),
    pause,
    resume() {
      set({ paused: false });
      drawn?.resume();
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
      leavePresence();
      putAway();
      sound?.close();
    },
  };
}
