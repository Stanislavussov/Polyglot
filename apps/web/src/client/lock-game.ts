import { isLockLang, type LockLang, STORIES, type Story, type StoryText } from "@polyglot/core/lock-books";
import type { FeatureState } from "@polyglot/core/paid-features";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { type LockBooks, lockWords, sayAnswer, sayClue, storyText } from "../lib/code-lock/books";
import { CODE_LENGTH } from "../lib/code-lock/clues";
import {
  fits,
  LOCK_LEVELS,
  LOCKS_PER_GAME,
  type Lock,
  type LockClue,
  type LockLevel,
  makeGame,
  THEMES,
} from "../lib/code-lock/puzzle";
import type { PlayedPhrase } from "../lib/learn-types";
import type { Access } from "./access";
import { keep, readKept } from "./kept";
import type { Language } from "./language";
import type { DeviceStorage, Haptics, LockLibrary } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

/** In `translated`: not a clue but the words on the lock. */
export const WORDS = -1;
/** On a dial of words before the first choice. */
const UNSET = -1;
const KEY = "polyglot.lock";
const FALLBACK: LockLang = "en";

/** One lock and how it went. Clues are known by their number in the lock. */
export interface PlayedLock extends Lock {
  lang: LockLang;
  dials: readonly number[];
  /** Tries that did not open it. */
  misses: number;
  /** Clues whose translation was opened. */
  translated: readonly number[];
  /** Clues a wrong code went against: read, but not understood. */
  broken: readonly number[];
  /** "shown": the learner asked for the code. */
  outcome: "opened" | "shown" | null;
}

/** A clue as it is shown, with the same one said in the learner's own language. */
export interface SaidClue {
  text: string;
  lang: LockLang;
  translation: string;
}

/** Opened at once and without a translation. */
const isClean = ({ outcome, misses, translated }: PlayedLock): boolean =>
  outcome === "opened" && misses === 0 && translated.length === 0;

interface Saved {
  level: LockLevel;
  /** A studied language or `ALL_LANGUAGES`; absent until chosen. */
  language?: string;
  locks: readonly PlayedLock[];
  index: number;
  /** The riddles met in earlier games, the latest last. */
  told: readonly Story[];
}

/** The game's riddles the learner got to: those of a game left halfway are still new. */
const met = ({ locks, index }: Saved): Story[] =>
  locks.slice(0, index + 1).flatMap(({ theme }) => (theme === "numbers" ? [] : [theme]));

function load(storage: DeviceStorage): Saved {
  const first: Saved = { level: "easy", locks: [], index: 0, told: [] };
  const saved = { ...first, ...readKept<Partial<Saved>>(storage, KEY) };
  const isKnown =
    Array.isArray(saved.locks) && saved.locks.every((lock) => isLockLang(lock.lang) && THEMES.includes(lock.theme));
  return {
    ...saved,
    level: LOCK_LEVELS.find((level) => level === saved.level) ?? first.level,
    ...(isKnown ? {} : { locks: [], index: 0 }),
    told: Array.isArray(saved.told) ? saved.told.filter((story) => STORIES.includes(story)) : [],
  };
}

export interface LockState {
  /** What a reload brings back. */
  saved: Saved;
  /** The clue the last code went against; the sign goes with the first turn of a dial after it. */
  against: number | null;
  /** The stories come from files of their own, so a game waits for them; "failed" when they did not come. */
  reading: "loading" | "failed" | null;
  books: LockBooks;
  /** Translations opened after the lock: free to look at, and not all at once, since they would push the lock down. */
  lookedUp: readonly number[];
}

export interface LockGame extends Store<LockState> {
  /** The game left on this device, once its words are here. */
  resume: () => Promise<void>;
  start: () => Promise<void>;
  retry: () => Promise<void>;
  /** Begins anew only when a game is under way: before and after it a language is a choice, not a start. */
  playIn: (language: string) => Promise<void>;
  choose: (level: LockLevel) => void;
  turn: (dial: number, digit: number) => void;
  tryCode: () => void;
  /** `WORDS` for those on the lock. */
  translate: (clue: number) => void;
  showCode: () => void;
  next: () => void;
  phase: () => "loading" | "failed" | "intro" | "playing" | "done";
  language: () => string;
  /** What clues are translated into; the language of the app stands in for one the game does not speak. */
  into: () => LockLang;
  lock: () => PlayedLock | null;
  isLast: () => boolean;
  /** Every dial was given something. */
  isSet: () => boolean;
  isTranslated: (clue: number) => boolean;
  /** Of a lock with words; `own` once the learner asked for its words. */
  story: () => { text: StoryText; own: StoryText | null } | null;
  clues: () => (SaidClue & { clue: LockClue })[];
  answer: () => string;
  /** How many were opened at once and without a translation. */
  clean: () => number;
  toRemember: () => SaidClue[];
  /** The words of the riddles after the game: of those where help was needed, and of the rest. */
  words: () => { helped: PlayedPhrase[]; clean: PlayedPhrase[] };
  /** Whether what is said in a language can be heard. */
  speech: (lang: string) => FeatureState;
  /** The language of the words after the game. */
  playedLang: () => string;
}

/**
 * "Crack the code": four riddles and a lock with digits, each a few sentences in the studied language that leave one answer. Nothing here is
 * the learner's own word, so nothing is graded; the device makes the locks itself and needs no server.
 */
export function createLockGame(ports: {
  access: Pick<Access, "of">;
  haptics: Haptics;
  language: Pick<Language, "code">;
  lockLibrary: LockLibrary;
  practice: Pick<Practice, "step">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}): LockGame {
  const { access, haptics, language: texts, lockLibrary, practice, settings, storage } = ports;
  const saved = load(storage);
  const { get, set, subscribe } = createStore<LockState>({
    saved,
    against: null,
    reading: saved.locks.length > 0 ? "loading" : null,
    books: {},
    lookedUp: [],
  });

  function change(next: Partial<Saved>, more: Partial<LockState> = {}): void {
    set({ ...more, saved: { ...get().saved, ...next } });
    keep(storage, KEY, get().saved);
  }

  const studied = () => settings.get().settings?.learningLangs ?? [];
  const spoken = () => studied().filter(isLockLang);
  function language(): string {
    const chosen = get().saved.language;
    const known = spoken();
    if (chosen === ALL_LANGUAGES && known.length > 1) return ALL_LANGUAGES;
    return known.find((code) => code === chosen) ?? known[0] ?? FALLBACK;
  }
  const native = () => settings.get().settings?.nativeLang ?? "";
  const into = (): LockLang => [native(), texts.code()].find(isLockLang) ?? FALLBACK;

  const lock = () => get().saved.locks[get().saved.index] ?? null;
  /** The lock on screen; null too once it is open: nothing about it changes then. */
  const shut = () => {
    const current = lock();
    return current?.outcome ? null : current;
  };
  function changeLock(next: Partial<PlayedLock>, more?: Partial<LockState>): void {
    const { index, locks } = get().saved;
    change({ locks: locks.map((one, i) => (i === index ? { ...one, ...next } : one)) }, more);
  }

  function phase(): ReturnType<LockGame["phase"]> {
    const { reading, saved: now } = get();
    if (reading) return reading;
    if (now.locks.length === 0) return "intro";
    return lock() ? "playing" : "done";
  }

  async function read(langs: readonly LockLang[]): Promise<boolean> {
    set({ reading: "loading" });
    try {
      const wanted = [...new Set([...langs, into()])].filter((lang) => !get().books[lang]);
      const books = await Promise.all(wanted.map(async (lang) => [lang, await lockLibrary.read(lang)] as const));
      set({ books: { ...get().books, ...Object.fromEntries(books) }, reading: null });
      return true;
    } catch {
      set({ reading: "failed" });
      return false;
    }
  }

  async function resume(): Promise<void> {
    const { locks } = get().saved;
    if (locks.length > 0) await read(locks.map(({ lang }) => lang));
  }

  async function start(): Promise<void> {
    const langs = language() === ALL_LANGUAGES ? spoken() : [language() as LockLang];
    if (!(await read(langs))) return;
    // Mixed languages take turns from a random one, so five locks never fall to a single language.
    const from = Math.floor(Math.random() * langs.length);
    const before = met(get().saved);
    const told = [...get().saved.told.filter((story) => !before.includes(story)), ...before];
    const locks = makeGame(get().saved.level, told).map((made, i) => ({
      ...made,
      lang: langs[(from + i) % langs.length] ?? FALLBACK,
      dials: Array.from({ length: CODE_LENGTH }, () => (made.theme === "numbers" ? 0 : UNSET)),
      misses: 0,
      translated: [],
      broken: [],
      outcome: null,
    }));
    change({ told, locks, index: 0 }, { against: null, lookedUp: [] });
    practice.step("lock", "started");
  }

  const isSet = () => lock()?.dials.every((dial) => dial !== UNSET) === true;
  const studies = (lang: string) => studied().includes(lang);
  const said = (clue: LockClue, lang: LockLang): SaidClue => ({
    text: sayClue(get().books, clue, lang),
    lang,
    translation: sayClue(get().books, clue, into()),
  });
  /** The words of the riddles among these locks. */
  function wordsOf(locks: readonly PlayedLock[]): PlayedPhrase[] {
    const own = into();
    return locks.flatMap(({ lang, theme }) => {
      if (theme === "numbers") return [];
      // Someone who studies none of the game's languages plays in English; the server saves only a studied one.
      const savable = studies(lang) && native() === own && lang !== own;
      return lockWords(get().books, theme, { lang, into: own, savable });
    });
  }

  return {
    get,
    subscribe,
    resume,
    start,
    retry: () => (get().saved.locks.length > 0 ? resume() : start()),
    async playIn(code) {
      change({ language: code });
      if (phase() === "playing") await start();
    },
    choose: (level) => change({ level }),
    turn(dial, digit) {
      const current = shut();
      if (!current) return;
      // Digits go round; words are chosen, not passed.
      const at = current.theme === "numbers" ? ((digit % 10) + 10) % 10 : digit;
      changeLock({ dials: current.dials.map((was, i) => (i === dial ? at : was)) }, { against: null });
    },
    tryCode() {
      const current = shut();
      if (!current || !isSet()) return;
      const { broken, clues, dials, misses } = current;
      const wrong = clues.findIndex((clue) => !fits(clue, dials));
      // The clues leave one code, so a code that fits all of them is the code.
      if (wrong === -1) {
        changeLock({ outcome: "opened" }, { against: null });
        haptics.play("success");
        return;
      }
      changeLock(
        { misses: misses + 1, broken: broken.includes(wrong) ? broken : [...broken, wrong] },
        { against: wrong },
      );
      haptics.play("error");
    },
    translate(clue) {
      const { lookedUp } = get();
      const current = shut();
      if (!current) set({ lookedUp: [...lookedUp, clue] });
      else if (!current.translated.includes(clue)) changeLock({ translated: [...current.translated, clue] });
    },
    showCode() {
      const current = shut();
      if (current) changeLock({ dials: [...current.code], outcome: "shown" }, { against: null });
    },
    next() {
      if (!lock()?.outcome) return;
      change({ index: get().saved.index + 1 }, { lookedUp: [] });
      if (!lock()) practice.step("lock", "finished");
    },
    phase,
    language,
    into,
    lock,
    isLast: () => get().saved.index === LOCKS_PER_GAME - 1,
    isSet,
    isTranslated: (clue) => lock()?.translated.includes(clue) === true || get().lookedUp.includes(clue),
    story() {
      const { books } = get();
      const current = lock();
      const text = current && storyText(books, current.theme, current.lang);
      if (!text) return null;
      return { text, own: current.translated.includes(WORDS) ? storyText(books, current.theme, into()) : null };
    },
    clues() {
      const current = lock();
      return current ? current.clues.map((clue) => ({ clue, ...said(clue, current.lang) })) : [];
    },
    answer() {
      const current = lock();
      return current ? sayAnswer(get().books, current.theme, current.code, current.lang) : "";
    },
    clean: () => get().saved.locks.filter(isClean).length,
    toRemember: () =>
      get().saved.locks.flatMap(({ clues, lang, translated, broken }) =>
        clues.filter((_, i) => translated.includes(i) || broken.includes(i)).map((clue) => said(clue, lang)),
      ),
    words() {
      const { locks } = get().saved;
      return { helped: wordsOf(locks.filter((one) => !isClean(one))), clean: wordsOf(locks.filter(isClean)) };
    },
    speech: (lang) => (studies(lang) ? access.of("pronunciation") : "off"),
    playedLang() {
      const riddles = get().saved.locks.filter(({ theme }) => theme !== "numbers");
      return (riddles.find((one) => !isClean(one)) ?? riddles[0])?.lang ?? "";
    },
  };
}
