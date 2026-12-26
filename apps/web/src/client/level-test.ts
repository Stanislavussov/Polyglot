import type { LevelQuestion, LevelStep } from "../lib/types";
import type { Api } from "./api";
import type { Clock } from "./ports";
import { createStore, type Store } from "./store";

/** Questions of one level; the server says which level comes next once all of them are answered. */
const BLOCK = 6;
/** The most a learner can be asked: four levels. */
const LONGEST = 24;
export const SKIP = "x";
/** The next question's options stand where this one's were: a double tap must not answer both. */
const DOUBLE_TAP_MS = 350;

export interface LevelTestState {
  questions: readonly LevelQuestion[];
  answers: string;
  busy: boolean;
  failed: boolean;
  outcome: Exclude<LevelStep, { status: "ask" }> | null;
}

export const levelQuestion = ({ questions, answers }: LevelTestState): LevelQuestion | null =>
  questions[answers.length] ?? null;
export const levelProgress = ({ outcome, answers }: LevelTestState): number => (outcome ? 1 : answers.length / LONGEST);
export const canGoBack = ({ answers, busy, outcome }: LevelTestState): boolean =>
  answers.length > 0 && !busy && !outcome;

export interface LevelTest extends Store<LevelTestState> {
  /** Also the retry: the answers are still here. */
  load: () => Promise<void>;
  /** The question on screen has just come there. */
  shown: () => void;
  choose: (answer: number | typeof SKIP) => Promise<void>;
  back: () => void;
}

/**
 * The level test on the page. The answers are the whole state (see `playPlacement` in core): the questions of a level
 * come at once, so only every sixth answer waits for the network.
 */
export function createLevelTest(
  { api, clock }: { api: Pick<Api, "levelStep">; clock: Clock },
  lang: string,
): LevelTest {
  const { get, set, subscribe } = createStore<LevelTestState>({
    questions: [],
    answers: "",
    busy: false,
    failed: false,
    outcome: null,
  });
  let shownAt = Number.NEGATIVE_INFINITY;

  async function load(): Promise<void> {
    const { answers, busy, questions } = get();
    if (busy) return;
    set({ busy: true, failed: false });
    try {
      const step = await api.levelStep(lang, answers);
      if (step.status === "ask") set({ questions: [...questions.slice(0, answers.length), ...step.questions] });
      else set({ outcome: step });
    } catch {
      set({ failed: true });
    } finally {
      set({ busy: false });
    }
  }

  return {
    get,
    subscribe,
    load,
    shown() {
      shownAt = clock.now();
    },
    async choose(answer) {
      if (clock.now() - shownAt < DOUBLE_TAP_MS || get().busy || !levelQuestion(get())) return;
      set({ answers: get().answers + answer });
      if (!levelQuestion(get())) await load();
    },
    back() {
      if (!canGoBack(get())) return;
      const answers = get().answers.slice(0, -1);
      // Another answer here may lead to another level: what was loaded after this one is asked for again.
      const loaded = (Math.floor(answers.length / BLOCK) + 1) * BLOCK;
      set({ failed: false, answers, questions: get().questions.slice(0, loaded) });
    },
  };
}

/** A test left half-way, by a swipe that closed its sheet too, goes on from the same question until the app is opened anew. */
export interface LevelTests {
  of: (lang: string) => LevelTest;
}

export function createLevelTests(ports: Parameters<typeof createLevelTest>[0]): LevelTests {
  const begun = new Map<string, LevelTest>();
  return {
    of(lang) {
      const test = begun.get(lang);
      if (test && !test.get().outcome) return test;
      const fresh = createLevelTest(ports, lang);
      begun.set(lang, fresh);
      return fresh;
    },
  };
}
