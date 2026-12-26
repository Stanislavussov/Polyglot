import {
  fullPhrase,
  phrasesFor,
  RUN_LEVELS,
  RUN_TOPICS,
  type RunLevel,
  type RunPhrase,
} from "@polyglot/core/run-phrases";
import { gameLevel } from "../lib/game-level";
import { dayOf, remember } from "../lib/kids-memory";
import type { PlayedPhrase } from "../lib/learn-types";
import { DIAL, dealWaves, judge, nearness, signalOf, type Tile, type Verdict, type Wave } from "../lib/radio/radio";
import type { GameBooks, RadioSound, Radios } from "./game-ports";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import type { DeviceStorage, Haptics, Presence } from "./ports";
import type { Practice } from "./practice";
import { loadRadio, type RadioSettings, saveRadio } from "./radio-store";
import { createSaves, type Saves } from "./saves";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

/** The hand must rest on the wave: a knob swept past it catches nothing. */
const HOLD_MS = 650;

export interface RadioState {
  phase: "intro" | "playing" | "done" | "failed";
  /** The wave is looked for, then its phrase is put together, then it is there to be read. */
  stage: "seek" | "build" | "caught";
  saved: RadioSettings;
  /** Counts the games of this visit. */
  game: number;
  waves: readonly Wave[];
  index: number;
  /** Where the needle stands, in megahertz. */
  at: number;
  placed: readonly Tile[];
  verdict: Verdict | null;
  /** The tiles that do not belong to the phrase. */
  wrong: readonly number[];
  /** Phrases by id, and whether they were put together at the first try, without the answer. */
  clean: ReadonlyMap<string, boolean>;
  /** The answer was opened. */
  shown: boolean;
  /** This recording did not come. */
  noClip: boolean;
}

interface RadioPorts {
  gameBooks: Pick<GameBooks, "phrases">;
  haptics: Haptics;
  language: Pick<Language, "code" | "t">;
  learnApi: Pick<LearnApi, "saveHeardWord">;
  practice: Pick<Practice, "step">;
  presence: Pick<Presence, "follow">;
  radios: Radios;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}

export interface RadioGame extends Store<RadioState> {
  /** The words kept from the phrases. */
  words: Pick<Saves, "get" | "subscribe">;
  /** The game is in English: nobody else can play it. */
  isLearnt: () => boolean;
  level: () => RunLevel;
  /** Null when nothing is on the air: before a game and after it. */
  wave: () => Wave | null;
  /** From 0 to 1: how near the voice is. */
  near: () => number;
  /** What the receiver says of the air. */
  status: () => string;
  /** Played by the bar and the translation: the sound is off, or this recording did not come. */
  mute: () => boolean;
  /** The phrase of the wave, and what it means. */
  said: () => string;
  meaning: () => { lang: string; text: string } | undefined;
  /** What is wrong with the last answer. */
  message: () => string;
  /** The word of this wave the dictionary did not take. */
  failedWord: () => string | null;
  pickLevel: (level: RunLevel) => void;
  setSound: (on: boolean) => void;
  /** The same in the middle of a game: what is to be heard now begins at once. */
  turnSound: (on: boolean) => void;
  /** Call inside a tap: a phone lets sound out only from there. */
  begin: () => Promise<void>;
  tune: (at: number) => void;
  hear: (slowly?: boolean) => Promise<void>;
  place: (tiles: readonly Tile[]) => void;
  check: () => void;
  giveUp: () => void;
  next: () => void;
  keep: (word: string) => Promise<void>;
  listen: (phraseId: string) => void;
  /** The phrases of the last game. */
  missed: () => PlayedPhrase[];
  right: () => PlayedPhrase[];
  stop: () => void;
}

/** "Wave": phrases looked for on the dial by ear, then put together from words. */
export function createRadioGame(ports: RadioPorts): RadioGame {
  const { gameBooks, haptics, language, learnApi, practice, presence, radios, settings, storage } = ports;
  const { get, set, subscribe } = createStore<RadioState>({
    phase: "intro",
    stage: "seek",
    saved: loadRadio(storage),
    game: 0,
    waves: [],
    index: 0,
    at: DIAL.middle,
    placed: [],
    verdict: null,
    wrong: [],
    clean: new Map(),
    shown: false,
    noClip: false,
  });
  const words = createSaves({}, { atOnce: true });
  let sound: RadioSound | null = null;
  let isMissed = false;
  let holding: ReturnType<typeof setTimeout> | undefined;

  const chosen = () => settings.get().settings;
  const level = () => get().saved.level ?? gameLevel(RUN_LEVELS, chosen()?.levels?.en);
  const wave = () => (get().phase === "playing" ? (get().waves[get().index] ?? null) : null);
  const near = () => nearness(get().at, wave()?.at ?? Number.POSITIVE_INFINITY);
  const mute = () => !get().saved.sound || get().noClip;

  function change(patch: Partial<RadioSettings>): void {
    const saved = { ...get().saved, ...patch };
    set({ saved });
    saveRadio(storage, saved);
  }

  function meaningOf({ hints }: RunPhrase): { lang: string; text: string } | undefined {
    const code = [chosen()?.nativeLang ?? "", language.code()].find((candidate) => hints[candidate]);
    return code ? { lang: code, text: hints[code] as string } : undefined;
  }

  const played = (right: boolean): PlayedPhrase[] =>
    get()
      .waves.filter(({ phrase }) => get().clean.get(phrase.id) === right)
      .map(({ phrase }) => {
        const own = meaningOf(phrase);
        return {
          id: phrase.id,
          text: fullPhrase(phrase),
          ...(own ? { meaning: own } : {}),
          // A card needs the learner's own language, not only that of the site.
          savable: Boolean(phrase.hints[chosen()?.nativeLang ?? ""]),
        };
      });

  /** What is to be heard at this moment: the voice in the noise, or the caught phrase. */
  async function playWave(): Promise<void> {
    const now = wave();
    if (!now || !sound) return;
    if (!get().saved.sound) return sound.hush();
    const isSought = get().stage === "seek";
    const playing = isSought ? sound.seek(now.phrase.id) : sound.say(now.phrase.id);
    if (isSought) sound.near(near());
    if (!(await playing) && wave() === now) {
      set({ noClip: true });
      sound?.hush();
    }
  }

  async function hear(slowly = false): Promise<void> {
    const now = wave();
    if (!now || !sound) return;
    const heard = slowly ? sound.saySlowly(now.phrase.id) : sound.say(now.phrase.id);
    if (!(await heard) && wave() === now) set({ noClip: true });
  }

  /** What a wave begins with. */
  const NEW_WAVE = { stage: "seek", placed: [], verdict: null, wrong: [], shown: false, noClip: false } as const;
  function seek(at: Partial<RadioState>): void {
    isMissed = false;
    set({ ...NEW_WAVE, ...at });
    void playWave();
  }

  function capture(): void {
    const now = wave();
    if (!now || get().stage !== "seek") return;
    set({ at: now.at, stage: "build" });
    haptics.play("success");
    void playWave();
  }

  /** At once, not at the end: a game left halfway counts too. */
  function settle(shown: boolean): void {
    const now = wave();
    if (!now) return;
    const { id } = now.phrase;
    const right = !isMissed && !shown;
    change({ known: remember(get().saved.known, new Map([[id, right]]), dayOf(new Date())) });
    set({ clean: new Map([...get().clean, [id, right]]), shown, stage: "caught" });
    if (!shown) haptics.play("success");
  }

  // Nobody listens in a hidden tab.
  const leavePresence = presence.follow((here) => (here ? sound?.wake() : sound?.rest()));

  return {
    get,
    subscribe,
    words,
    isLearnt: () => chosen()?.learningLangs.includes("en") ?? false,
    level,
    wave,
    near,
    status: () => language.t(`web.radio.signal.${get().stage === "seek" ? signalOf(near()) : "caught"}`),
    mute,
    said() {
      const now = wave();
      return now ? fullPhrase(now.phrase) : "";
    },
    meaning() {
      const now = wave();
      return now ? meaningOf(now.phrase) : undefined;
    },
    message() {
      const { verdict } = get();
      if (!verdict || verdict === "right") return "";
      return language.t(`web.radio.hint.${verdict}${verdict === "decoy" && mute() ? ".mute" : ""}`);
    },
    failedWord() {
      const { failed } = words.get();
      return failed && wave()?.words.includes(failed) ? failed : null;
    },
    pickLevel: (picked) => change({ level: picked }),
    setSound: (on) => change({ sound: on }),
    turnSound(on) {
      change({ sound: on });
      if (on) set({ noClip: false });
      void playWave();
    },
    async begin() {
      sound?.close();
      // Before the first wait: a phone lets sound out only from inside the tap.
      sound = radios.open();
      let waves: Wave[];
      try {
        const fitting = phrasesFor(await gameBooks.phrases(), level(), RUN_TOPICS);
        waves = dealWaves(fitting, get().saved.known, dayOf(new Date()), Math.random);
      } catch {
        set({ phase: "failed" });
        return;
      }
      practice.step("radio", "started");
      seek({ waves, index: 0, at: DIAL.middle, clean: new Map(), game: get().game + 1, phase: "playing" });
    },
    tune(at) {
      if (get().stage !== "seek") return;
      set({ at });
      if (!mute()) sound?.near(near());
      clearTimeout(holding);
      if (signalOf(near()) === "hold") holding = setTimeout(capture, HOLD_MS);
    },
    hear,
    place(placed) {
      // The words struck out stay marked until they are taken back; what was said of the old answer goes.
      const wrong = get().wrong.filter((index) => placed.some((tile) => tile.index === index));
      set({ placed, wrong, verdict: null });
    },
    check() {
      const now = wave();
      if (!now) return;
      const { placed } = get();
      const verdict = judge(now, placed);
      set({ verdict });
      if (verdict === "right") return settle(false);
      isMissed = true;
      set({ wrong: placed.filter(({ decoy }) => decoy).map(({ index }) => index) });
      haptics.play("error");
      if (!mute()) void hear();
    },
    giveUp() {
      settle(true);
      if (!mute()) void hear();
    },
    next() {
      sound?.hush();
      const { index, waves } = get();
      if (index < waves.length - 1) return seek({ index: index + 1 });
      set({ phase: "done" });
      practice.step("radio", "finished");
    },
    async keep(word) {
      const now = wave();
      if (!now) return;
      await words.save(word, async () => {
        await learnApi.saveHeardWord(now.phrase.id, word);
        practice.step("radio", "saved");
      });
    },
    listen: (phraseId) => void sound?.say(phraseId),
    missed: () => played(false),
    right: () => played(true),
    stop() {
      leavePresence();
      clearTimeout(holding);
      sound?.close();
    },
  };
}
