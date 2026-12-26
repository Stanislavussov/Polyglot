import { type Exercise, grade, mixed, type Verdict } from "@polyglot/core/study";
import type { Clock } from "./ports";
import { createStore, type Store } from "./store";

/** A word of the sentence to be put together. */
export interface Tile {
  text: string;
  index: number;
}

type Sorted = Extract<Exercise, { kind: "sort" }>["items"][number];

export interface StudyExerciseState {
  placed: readonly Tile[];
  /** For each thing to sort, by its place in the exercise: the pile it was put on. */
  sorted: readonly (number | undefined)[];
  typed: string;
  given: string;
  verdict: Verdict | null;
  claimed: boolean;
  reported: boolean;
  /** The complaint did not leave. */
  failed: boolean;
}

export interface StudyExerciseScreen extends Store<StudyExerciseState> {
  options: readonly string[];
  tiles: readonly Tile[];
  /** What is to be sorted, in the order it is shown. */
  piles: readonly { item: Sorted; index: number }[];
  /** The part of the sentence to be put right. */
  marked: string;
  ready: () => boolean;
  place: (placed: readonly Tile[]) => void;
  sort: (index: number, pile: number) => void;
  type: (typed: string) => void;
  /** False when nothing came of it: it is answered already, or the tap was the second of a double one. */
  choose: (option: string) => boolean;
  check: () => boolean;
  /** False: the tap was the second of a double one. */
  goOn: () => boolean;
  claim: () => void;
  report: () => void;
}

/** "Next" takes the place of "Check", and the next question that of this one: a double tap must not do both. */
const DOUBLE_TAP_MS = 350;

/** One question, answered once. */
export function createStudyExercise(
  { clock }: { clock: Clock },
  options: {
    exercise: Exercise;
    lang: string;
    /** Sends a complaint; `answer` is what the learner gave. */
    complain?: (kind: "mine" | "wrong", answer: string) => Promise<void>;
    onAnswered: (answer: string) => void;
    onClaimed: () => void;
    onNext: () => void;
  },
): StudyExerciseScreen {
  const { exercise, lang, complain, onAnswered, onClaimed, onNext } = options;
  const seed = exercise.id;
  const marked = exercise.kind === "fix" ? (/\[([^\]]+)\]/.exec(exercise.prompt)?.[1] ?? "") : "";
  const { get, set, subscribe } = createStore<StudyExerciseState>({
    placed: [],
    sorted: [],
    typed: marked,
    given: "",
    verdict: null,
    claimed: false,
    reported: false,
    failed: false,
  });
  const tiles =
    exercise.kind === "order"
      ? mixed(
          exercise.tiles.map((text, index) => ({ text, index })),
          seed,
        )
      : [];

  function ready(): boolean {
    const { placed, sorted, typed } = get();
    if (exercise.kind === "order") return placed.length === tiles.length;
    if (exercise.kind === "sort") return exercise.items.every((_, index) => sorted[index] !== undefined);
    return typed.trim() !== "" && typed.trim() !== marked;
  }
  function answerNow(): string {
    const { placed, sorted, typed } = get();
    if (exercise.kind === "order") return placed.map(({ text }) => text).join(" ");
    if (exercise.kind === "sort") return exercise.items.map((_, index) => sorted[index] ?? "").join("");
    return typed.trim();
  }

  let changedAt = clock.now();
  const tooSoon = () => clock.now() - changedAt < DOUBLE_TAP_MS;

  function settle(given: string): boolean {
    if (get().verdict || tooSoon()) return false;
    set({ given, verdict: grade(lang, exercise, given) });
    changedAt = clock.now();
    onAnswered(given);
    return true;
  }

  /** Shown as done at once, and taken back when it did not leave. */
  async function send(kind: "mine" | "wrong", flag: "claimed" | "reported"): Promise<void> {
    set({ [flag]: true, failed: false });
    try {
      await complain?.(kind, get().given);
    } catch {
      set({ [flag]: false, failed: true });
    }
  }

  return {
    get,
    subscribe,
    options: exercise.kind === "choose" ? mixed([exercise.answer, ...exercise.wrong], seed) : [],
    tiles,
    piles:
      exercise.kind === "sort"
        ? mixed(
            exercise.items.map((item, index) => ({ item, index })),
            seed,
          )
        : [],
    marked,
    ready,
    place: (placed) => set({ placed }),
    sort(index, pile) {
      const sorted = [...get().sorted];
      sorted[index] = pile;
      set({ sorted });
    },
    type: (typed) => set({ typed }),
    choose: settle,
    check: () => ready() && settle(answerNow()),
    goOn() {
      if (tooSoon()) return false;
      onNext();
      return true;
    },
    claim() {
      // Counted at the learner's word, whether or not the message gets through.
      onClaimed();
      void send("mine", "claimed");
    },
    report: () => void send("wrong", "reported"),
  };
}
