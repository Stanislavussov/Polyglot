import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import {
  fullPair,
  meaningOf,
  PAIR_LEVELS,
  type PairKind,
  type PairLevel,
  type WordPair,
} from "@polyglot/core/slope-pairs";
import { gameLevel } from "../lib/game-level";
import { dayOf } from "../lib/kids-memory";
import type { PlayedPhrase } from "../lib/learn-types";
import type { Room, SlopeHud, SlopeResult } from "../lib/slope/hud";
import { chooseFamilies, type Family } from "../lib/slope/ride";
import type { DrawnSlope, GameBooks, GameSound, GameSounds, GameStages, Surface } from "./game-ports";
import type { Language } from "./language";
import type { OwnMonster } from "./own-monster";
import type { DeviceStorage, Look, Presence } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { loadSlope, rememberRide, type SlopeSettings, saveSlope } from "./slope-store";
import { createStore, type Store } from "./store";

export interface SlopeState {
  phase: "intro" | "riding" | "done" | "failed";
  saved: SlopeSettings;
  /** Counts the rides of this visit: each is drawn on a surface of its own. */
  game: number;
  /** Null until the ride is drawn. */
  hud: SlopeHud | null;
  paused: boolean;
  families: readonly Family[];
  result: SlopeResult | null;
}

interface SlopePorts {
  gameBooks: Pick<GameBooks, "pairs">;
  gameSounds: GameSounds;
  gameStages: Pick<GameStages, "slope">;
  language: Pick<Language, "code">;
  look: Pick<Look, "deviceIsCalm">;
  ownMonster: Pick<OwnMonster, "get">;
  practice: Pick<Practice, "step">;
  presence: Pick<Presence, "here" | "follow">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}

export interface SlopeGame extends Store<SlopeState> {
  /** The game is in English: nobody else can play it. */
  isLearnt: () => boolean;
  level: () => PairLevel;
  calm: () => boolean;
  /** The language the meanings are given in. */
  hintLang: () => string;
  pickKind: (kind: PairKind) => void;
  pickLevel: (level: PairLevel) => void;
  setCalm: (calm: boolean) => void;
  turnSound: (on: boolean) => void;
  /** Call inside a tap: a phone lets sound out only from there. */
  begin: () => Promise<void>;
  /** The place to draw the begun ride on. Resolves once it goes; `putAway` when the place is gone. */
  draw: (surface: Surface) => Promise<void>;
  putAway: () => void;
  jump: () => void;
  /** How much of the picture the texts over it take. */
  makeRoom: (room: Room) => void;
  pause: () => void;
  resume: () => void;
  leave: () => void;
  listen: (pairId: string) => void;
  /** The pairs of the last ride. */
  missed: () => PlayedPhrase[];
  right: () => PlayedPhrase[];
  stop: () => void;
}

/** "Word slope" around the ride itself: which pairs it brings, and what is kept of them for the next one. */
export function createSlopeGame(ports: SlopePorts): SlopeGame {
  const { gameBooks, gameSounds, gameStages, language, look, ownMonster, practice, presence, settings, storage } =
    ports;
  const { get, set, subscribe } = createStore<SlopeState>({
    phase: "intro",
    saved: loadSlope(storage),
    game: 0,
    hud: null,
    paused: false,
    families: [],
    result: null,
  });
  let sound: GameSound | null = null;
  let drawn: DrawnSlope | null = null;
  /** The pairs met before this ride, whatever it adds. */
  let known: ReadonlySet<string> = new Set();
  // Raised when the place to draw on is gone: a ride still loading for it must not begin.
  let place = 0;

  const chosen = () => settings.get().settings;
  const level = () => get().saved.level ?? gameLevel(PAIR_LEVELS, chosen()?.levels?.en);
  const calm = () => get().saved.calm ?? look.deviceIsCalm();
  const hintLang = () => chosen()?.nativeLang ?? language.code();

  function change(patch: Partial<SlopeSettings>): void {
    const saved = { ...get().saved, ...patch };
    set({ saved });
    saveSlope(storage, saved);
  }

  const played = (pair: WordPair): PlayedPhrase => ({
    id: pair.id,
    text: fullPair(pair),
    meaning: meaningOf(pair, hintLang()),
    example: pair.example,
    // An explanation in English is no translation: a card needs the learner's own language.
    savable: hintLang() !== "en" && Boolean(pair.meanings[hintLang()]),
  });

  function fail(): void {
    sound?.hush();
    set({ phase: "failed" });
  }

  function onEnd(result: SlopeResult): void {
    change({ known: rememberRide(get().saved.known, result.played, dayOf(new Date())) });
    set({ result, phase: "done" });
    practice.step("slope", "finished");
  }

  function pause(): void {
    if (drawn?.pause()) set({ paused: true });
  }
  // Nobody watches a ride in a hidden tab.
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
    isLearnt: () => chosen()?.learningLangs.includes("en") ?? false,
    level,
    calm,
    hintLang,
    pickKind: (kind) => change({ kind }),
    pickLevel: (picked) => change({ level: picked }),
    setCalm: (on) => change({ calm: on }),
    turnSound(on) {
      change({ sound: on });
      sound?.turn(on);
    },
    async begin() {
      const { kind, known: knowledge, sound: on } = get().saved;
      sound?.close();
      // Before the first wait: a phone lets sound out only from inside the tap.
      sound = gameSounds.open("slope", { speaks: true, on });
      let families: readonly Family[];
      try {
        const fitting = (await gameBooks.pairs()).filter((pair) => pair.kind === kind && pair.level === level());
        families = chooseFamilies(fitting, knowledge, dayOf(new Date()), Math.random);
      } catch {
        fail();
        return;
      }
      known = new Set(Object.keys(knowledge));
      set({ families, game: get().game + 1, phase: "riding" });
    },
    async draw(surface) {
      if (!sound) return;
      const mine = place;
      const isGone = () => mine !== place;
      try {
        const started = await gameStages.slope(surface, {
          monster: ownMonster.get().monster ?? DEFAULT_MONSTER,
          families: get().families,
          known,
          calm: calm(),
          still: look.deviceIsCalm(),
          sound,
          onHud: (hud) => set({ hud }),
          onEnd,
        });
        // Left while the game was loading.
        if (isGone()) return started.dispose();
        drawn = started;
      } catch {
        if (!isGone()) fail();
        return;
      }
      practice.step("slope", "started");
      if (!presence.here()) pause();
    },
    putAway,
    jump: () => drawn?.jump(),
    makeRoom: (room) => drawn?.makeRoom(room),
    pause,
    resume() {
      set({ paused: false });
      drawn?.resume();
    },
    leave() {
      sound?.hush();
      set({ phase: "intro" });
    },
    listen: (pairId) => sound?.sayNow(pairId),
    missed: () => get().result?.missed.map(played) ?? [],
    right() {
      const { families, result } = get();
      const wrong = new Set(result?.missed.map(({ id }) => id));
      return families
        .flatMap(({ partners }) => partners)
        .filter(({ id }) => result?.played.has(id) && !wrong.has(id))
        .map(played);
    },
    stop() {
      leavePresence();
      putAway();
      sound?.close();
    },
  };
}
