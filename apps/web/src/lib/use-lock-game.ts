import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { computed, ref, watch } from "vue";
import { type Clue, CODE_LENGTH, holds } from "./code-lock/clues";
import type { LockLang } from "./code-lock/numbers";
import { LOCK_LEVELS, type Lock, type LockLevel, makeLock } from "./code-lock/puzzle";
import { isLockLang } from "./code-lock/sayings";
import { haptic } from "./haptics";
import { practiceStep } from "./practice-log";

export const LOCKS_PER_GAME = 5;
const KEY = "polyglot.lock";
const FALLBACK: LockLang = "en";

/** One lock and how it went. Clues are known by their number in the lock. */
export interface PlayedLock extends Lock {
  lang: LockLang;
  dials: number[];
  /** Tries that did not open it. */
  misses: number;
  /** Clues whose translation was opened. */
  translated: number[];
  /** Clues a wrong code went against: read, but not understood. */
  broken: number[];
  /** "shown": the learner asked for the code. */
  outcome: "opened" | "shown" | null;
}

export interface ClueToRemember {
  clue: Clue;
  lang: LockLang;
}

interface Saved {
  level: LockLevel;
  /** A studied language or `ALL_LANGUAGES`; absent until chosen. */
  language?: string;
  locks: PlayedLock[];
  index: number;
}

function load(): Saved {
  const first: Saved = { level: "easy", locks: [], index: 0 };
  try {
    const saved = { ...first, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) };
    const known = Array.isArray(saved.locks) && saved.locks.every((lock) => isLockLang(lock.lang));
    return {
      ...saved,
      level: LOCK_LEVELS.find((level) => level === saved.level) ?? first.level,
      ...(known ? {} : { locks: [], index: 0 }),
    };
  } catch {
    return first;
  }
}

/**
 * "Crack the code": five locks, each with a few sentences in the studied language that leave one code. Nothing here is
 * the learner's own word, so nothing is graded; the browser makes the locks itself and needs no server.
 */
export function useLockGame(studied: () => readonly string[]) {
  const saved = ref<Saved>(load());
  watch(
    saved,
    (state) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        // A full or blocked storage loses only the way back into this game.
      }
    },
    { deep: true, flush: "sync" },
  );

  const spoken = computed(() => studied().filter(isLockLang));
  /** What the learner chose, as long as they still study it. */
  const language = computed(() => {
    const chosen = saved.value.language;
    if (chosen === ALL_LANGUAGES && spoken.value.length > 1) return ALL_LANGUAGES;
    return spoken.value.find((code) => code === chosen) ?? spoken.value[0] ?? FALLBACK;
  });
  const level = computed(() => saved.value.level);

  /** The clue the last code went against; the sign goes with the first turn of a dial after it. */
  const against = ref<number | null>(null);
  const lock = computed(() => saved.value.locks[saved.value.index] ?? null);
  const phase = computed(() => (saved.value.locks.length === 0 ? "intro" : lock.value ? "playing" : "done"));

  const clean = computed(
    () =>
      saved.value.locks.filter(
        ({ outcome, misses, translated }) => outcome === "opened" && misses === 0 && translated.length === 0,
      ).length,
  );
  const toRemember = computed<ClueToRemember[]>(() =>
    saved.value.locks.flatMap(({ clues, lang, translated, broken }) =>
      clues.filter((_, i) => translated.includes(i) || broken.includes(i)).map((clue) => ({ clue, lang })),
    ),
  );

  function start(): void {
    const langs = language.value === ALL_LANGUAGES ? spoken.value : [language.value as LockLang];
    // Mixed languages take turns from a random one, so five locks never fall to a single language.
    const from = Math.floor(Math.random() * langs.length);
    saved.value.locks = Array.from({ length: LOCKS_PER_GAME }, (_, i) => ({
      ...makeLock(saved.value.level),
      lang: langs[(from + i) % langs.length] ?? FALLBACK,
      dials: Array.from({ length: CODE_LENGTH }, () => 0),
      misses: 0,
      translated: [],
      broken: [],
      outcome: null,
    }));
    saved.value.index = 0;
    against.value = null;
    practiceStep("lock", "started");
  }

  function turn(dial: number, digit: number): void {
    if (!lock.value || lock.value.outcome) return;
    lock.value.dials[dial] = ((digit % 10) + 10) % 10;
    against.value = null;
  }

  function tryCode(): void {
    const current = lock.value;
    if (!current || current.outcome) return;
    const wrong = current.clues.findIndex((clue) => !holds(clue, current.dials));
    // The clues leave one code, so a code that fits all of them is the code.
    if (wrong === -1) {
      current.outcome = "opened";
      against.value = null;
      haptic("success");
      return;
    }
    current.misses++;
    if (!current.broken.includes(wrong)) current.broken.push(wrong);
    against.value = wrong;
    haptic("error");
  }

  function translate(clue: number): void {
    if (lock.value && !lock.value.outcome && !lock.value.translated.includes(clue)) lock.value.translated.push(clue);
  }

  function showCode(): void {
    if (!lock.value || lock.value.outcome) return;
    lock.value.dials = [...lock.value.code];
    lock.value.outcome = "shown";
    against.value = null;
  }

  function next(): void {
    if (!lock.value?.outcome) return;
    saved.value.index++;
    if (!lock.value) practiceStep("lock", "finished");
  }

  /** Both begin the game anew only when one is under way: before and after it they are a choice, not a start. */
  function playIn(code: string): void {
    saved.value.language = code;
    if (phase.value === "playing") start();
  }

  function choose(next: LockLevel): void {
    saved.value.level = next;
  }

  return {
    against,
    choose,
    clean,
    index: computed(() => saved.value.index),
    language,
    level,
    lock,
    next,
    phase,
    playIn,
    showCode,
    start,
    toRemember,
    translate,
    tryCode,
    turn,
  };
}
