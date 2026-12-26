import { isApiError } from "../lib/api-error";
import type { MistakeCard, MistakesPage } from "../lib/talk-types";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";
import type { TalkApi } from "./talk-api";

/** Where a mistake was made; undefined: anywhere. */
export type MistakeSource = "conversation" | "grammar_check" | undefined;

export interface MistakesState {
  page: MistakesPage | null;
  items: readonly MistakeCard[];
  nextOffset: number | null;
  locked: boolean;
  failed: boolean;
  source: MistakeSource;
  resolved: boolean;
  loadingMore: boolean;
  practice: MistakeCard[] | null;
  starting: boolean;
}

export interface Mistakes extends Store<MistakesState> {
  /** `practising`: linked to from elsewhere to practise what is due. */
  start: (practising: boolean) => Promise<void>;
  setSource: (source: MistakeSource) => void;
  toggleResolved: () => void;
  more: () => Promise<void>;
  startPractice: () => Promise<void>;
  answered: () => void;
  closePractice: () => Promise<void>;
}

export function createMistakes({ talkApi }: { talkApi: Pick<TalkApi, "mistakes" | "dueMistakes"> }): Mistakes {
  const { get, set, subscribe } = createStore<MistakesState>({
    page: null,
    items: [],
    nextOffset: null,
    locked: false,
    failed: false,
    source: undefined,
    resolved: false,
    loadingMore: false,
    practice: null,
    starting: false,
  });
  let changed = false;

  async function load(): Promise<void> {
    const { source, resolved } = get();
    try {
      const page = await talkApi.mistakes({ source, resolved });
      set({ page, items: page.items, nextOffset: page.nextOffset });
    } catch (error) {
      set(isApiError(error) && error.code === "feature_locked" ? { locked: true } : { failed: true });
    }
  }

  async function startPractice(): Promise<void> {
    set({ starting: true });
    try {
      set({ practice: (await talkApi.dueMistakes()).items });
    } catch {
      set({ failed: true });
    } finally {
      set({ starting: false });
    }
  }

  return {
    get,
    subscribe,
    async start(practising) {
      await load();
      if (practising && (get().page?.dueCount ?? 0) > 0) await startPractice();
    },
    setSource(source) {
      set({ source });
      void load();
    },
    toggleResolved() {
      set({ resolved: !get().resolved });
      void load();
    },
    async more() {
      const { source, resolved, nextOffset } = get();
      if (nextOffset === null) return;
      set({ loadingMore: true });
      try {
        const next = await talkApi.mistakes({ source, resolved, offset: nextOffset });
        set({ items: [...get().items, ...next.items], nextOffset: next.nextOffset });
      } finally {
        set({ loadingMore: false });
      }
    },
    startPractice,
    answered() {
      changed = true;
    },
    async closePractice() {
      set({ practice: null });
      if (changed) await load();
      changed = false;
    },
  };
}

export interface MistakePracticeState {
  index: number;
  revealed: boolean;
  busy: boolean;
  failed: boolean;
  /** This answer was the last one the mistake needed. */
  fixedNow: boolean;
}

export interface MistakePractice extends Store<MistakePracticeState> {
  /** Null after the last one. */
  card: () => MistakeCard | null;
  reveal: () => void;
  answer: (knew: boolean) => Promise<void>;
}

/** Long enough to read that the mistake is gone from the list. */
const FIXED_MS = 1200;

/** "Fix the phrase", card after card. `onNext`: another card, or the end, takes the place of this one. */
export function createMistakePractice(
  { talkApi, practice }: { talkApi: Pick<TalkApi, "answerMistake">; practice: Pick<Practice, "step"> },
  { cards, onAnswered, onNext }: { cards: readonly MistakeCard[]; onAnswered: () => void; onNext: () => unknown },
): MistakePractice {
  const { get, set, subscribe } = createStore<MistakePracticeState>({
    index: 0,
    revealed: false,
    busy: false,
    failed: false,
    fixedNow: false,
  });
  const card = () => cards[get().index] ?? null;
  if (cards.length > 0) practice.step("mistakes", "started");

  return {
    get,
    subscribe,
    card,
    reveal: () => set({ revealed: true }),
    async answer(knew) {
      const current = card();
      if (!current || get().busy) return;
      set({ busy: true, failed: false });
      try {
        const { resolved } = await talkApi.answerMistake(current.id, knew);
        onAnswered();
        if (resolved) {
          set({ fixedNow: true });
          await new Promise<void>((resolve) => setTimeout(resolve, FIXED_MS));
        }
        set({ fixedNow: false, revealed: false, index: get().index + 1 });
        if (!card()) practice.step("mistakes", "finished");
        await onNext();
      } catch {
        set({ failed: true });
      } finally {
        set({ busy: false });
      }
    },
  };
}
