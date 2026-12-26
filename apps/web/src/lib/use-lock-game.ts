import { isLockLang, type LockLang, STORIES, type Story } from "@polyglot/core/lock-books";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { computed, ref, watch } from "vue";
import { loadBooks } from "./code-lock/books";
import { CODE_LENGTH } from "./code-lock/clues";
import { fits, LOCK_LEVELS, type Lock, type LockClue, type LockLevel, makeGame, THEMES } from "./code-lock/puzzle";
import { haptic } from "./haptics";
import { practiceStep } from "./practice-log";

/** In `translated`: not a clue but the words on the lock. */
export const WORDS = -1;
/** On a dial of words before the first choice. */
const UNSET = -1;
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
  clue: LockClue;
  lang: LockLang;
}

/** A lock with words that was played: which story, and in which language. */
export interface PlayedStory {
  story: Story;
  lang: LockLang;
}

/** Opened at once and without a translation. */
const isClean = ({ outcome, misses, translated }: PlayedLock): boolean =>
  outcome === "opened" && misses === 0 && translated.length === 0;

interface Saved {
  level: LockLevel;
  /** A studied language or `ALL_LANGUAGES`; absent until chosen. */
  language?: string;
  locks: PlayedLock[];
  index: number;
  /** The riddles met in earlier games, the latest last. */
  told: Story[];
}

/** The game's riddles the learner got to: those of a game left halfway are still new. */
const met = ({ locks, index }: Saved): Story[] =>
  locks.slice(0, index + 1).flatMap(({ theme }) => (theme === "numbers" ? [] : [theme]));

function load(): Saved {
  const first: Saved = { level: "easy", locks: [], index: 0, told: [] };
  try {
    const saved = { ...first, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>) };
    const known =
      Array.isArray(saved.locks) && saved.locks.every((lock) => isLockLang(lock.lang) && THEMES.includes(lock.theme));
    return {
      ...saved,
      level: LOCK_LEVELS.find((level) => level === saved.level) ?? first.level,
      ...(known ? {} : { locks: [], index: 0 }),
      told: Array.isArray(saved.told) ? saved.told.filter((story) => STORIES.includes(story)) : [],
    };
  } catch {
    return first;
  }
}

/**
 * "Crack the code": four riddles and a lock with digits, each a few sentences in the studied language that leave one answer. Nothing here is
 * the learner's own word, so nothing is graded; the browser makes the locks itself and needs no server.
 * `planLang`: the language of the plan it was opened from, until the learner picks another; their own choice stays as it was.
 */
export function useLockGame(studied: () => readonly string[], native: () => LockLang, planLang?: string) {
  const ofPlan = ref(planLang);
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
    const chosen = spoken.value.find((code) => code === ofPlan.value) ?? saved.value.language;
    if (chosen === ALL_LANGUAGES && spoken.value.length > 1) return ALL_LANGUAGES;
    return spoken.value.find((code) => code === chosen) ?? spoken.value[0] ?? FALLBACK;
  });
  const level = computed(() => saved.value.level);

  /** The clue the last code went against; the sign goes with the first turn of a dial after it. */
  const against = ref<number | null>(null);
  const lock = computed(() => saved.value.locks[saved.value.index] ?? null);
  /** The stories come from files of their own, so a game waits for them; "failed" when they did not come. */
  const books = ref<"ready" | "loading" | "failed">(saved.value.locks.length > 0 ? "loading" : "ready");
  const phase = computed(() => {
    if (books.value !== "ready") return books.value;
    return saved.value.locks.length === 0 ? "intro" : lock.value ? "playing" : "done";
  });
  const isSet = computed(() => lock.value?.dials.every((dial) => dial !== UNSET) === true);

  async function read(langs: readonly LockLang[]): Promise<boolean> {
    books.value = "loading";
    try {
      await loadBooks([...new Set([...langs, native()])]);
      books.value = "ready";
      return true;
    } catch {
      books.value = "failed";
      return false;
    }
  }

  /** The game left on this device, once its words are here. */
  async function resume(): Promise<void> {
    // One in another language gives way, as in the other games.
    if (ofPlan.value === language.value && saved.value.locks.some(({ lang }) => lang !== ofPlan.value)) {
      saved.value.locks = [];
      saved.value.index = 0;
      books.value = "ready";
    }
    if (saved.value.locks.length > 0) await read(saved.value.locks.map(({ lang }) => lang));
  }

  const clean = computed(() => saved.value.locks.filter(isClean).length);
  /** The stories whose words are offered after the game: those where help was needed, and the rest. */
  const stories = computed(() => {
    const told = (locks: readonly PlayedLock[]): PlayedStory[] =>
      locks.flatMap(({ theme, lang }) => (theme === "numbers" ? [] : [{ story: theme, lang }]));
    const { locks } = saved.value;
    return { helped: told(locks.filter((played) => !isClean(played))), clean: told(locks.filter(isClean)) };
  });
  const toRemember = computed<ClueToRemember[]>(() =>
    saved.value.locks.flatMap(({ clues, lang, translated, broken }) =>
      clues.filter((_, i) => translated.includes(i) || broken.includes(i)).map((clue) => ({ clue, lang })),
    ),
  );

  async function start(): Promise<void> {
    const langs = language.value === ALL_LANGUAGES ? spoken.value : [language.value as LockLang];
    if (!(await read(langs))) return;
    // Mixed languages take turns from a random one, so five locks never fall to a single language.
    const from = Math.floor(Math.random() * langs.length);
    const before = met(saved.value);
    saved.value.told = [...saved.value.told.filter((story) => !before.includes(story)), ...before];
    saved.value.locks = makeGame(saved.value.level, saved.value.told).map((made, i) => ({
      ...made,
      lang: langs[(from + i) % langs.length] ?? FALLBACK,
      dials: Array.from({ length: CODE_LENGTH }, () => (made.theme === "numbers" ? 0 : UNSET)),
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
    // Digits go round; words are chosen, not passed.
    lock.value.dials[dial] = lock.value.theme === "numbers" ? ((digit % 10) + 10) % 10 : digit;
    against.value = null;
  }

  function tryCode(): void {
    const current = lock.value;
    if (!current || current.outcome || !isSet.value) return;
    const wrong = current.clues.findIndex((clue) => !fits(clue, current.dials));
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

  /** Begins anew only when a game is under way: before and after it a language is a choice, not a start. */
  async function playIn(code: string): Promise<void> {
    saved.value.language = code;
    ofPlan.value = undefined;
    if (phase.value === "playing") await start();
  }

  function choose(next: LockLevel): void {
    saved.value.level = next;
  }

  return {
    against,
    choose,
    clean,
    isSet,
    index: computed(() => saved.value.index),
    language,
    level,
    lock,
    next,
    phase,
    playIn,
    resume,
    retry: () => (saved.value.locks.length > 0 ? resume() : start()),
    showCode,
    start,
    stories,
    toRemember,
    translate,
    tryCode,
    turn,
  };
}
