import {
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
  snakeSummary,
} from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { ApiError, api } from "./api";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import type { SaveState } from "./save-button";
import { type HistoryWord, historyOf, loadSnake, type PlayedWord, saveSnake, today } from "./snake-store";
import type { AudioAccess } from "./types";

/** Long enough to enjoy the finished word, short enough to keep the pace. */
const SOLVED_MS = 1100;
const MISSED_MS = 450;
/** The server takes at most this many. */
const MAX_SEEN = 200;
const MAX_HISTORY = 200;

const sameWord = (a: HistoryWord, b: HistoryWord) =>
  a.language === b.language && a.item.answer.toLowerCase() === b.item.answer.toLowerCase();

export type BoardTone = "play" | "solved" | "missed" | "answer";

export interface BoardView {
  item: SnakeItem;
  index: number;
  board: NonNullable<SnakeSession["board"]>;
  chain: number[];
  hint: number | null;
  tone: BoardTone;
}

export type SnakeStatus =
  | { kind: "intro" }
  | { kind: "missed"; hint: string | null }
  | { kind: "hint"; hint: string }
  | { kind: "solved"; streak: number }
  | { kind: "answer"; answer: string };

/**
 * One visit to the word game. The rules run here, in the browser, through the core engine; the
 * server deals the words and takes each result as a review.
 */
export function useSnakeGame() {
  const game = shallowRef<SnakeSession | null>(null);
  const phase = ref<"loading" | "failed" | "empty" | "ready">("loading");
  // The board just played stays on screen for a moment while the engine is already on the next word.
  const frozen = shallowRef<BoardView | null>(null);
  const status = ref<SnakeStatus>({ kind: "intro" });
  const unsent = ref<PlayedWord[]>([]);
  const saveFailed = ref(false);
  const audio = ref<AudioAccess>("off");
  const language = ref<string>();
  const removed = ref<number[]>([]);
  const savingWord = ref(false);
  const history = shallowRef<HistoryWord[]>([]);
  let seen: number[] = [];
  let seenStarters: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending: Promise<void> | null = null;

  const view = computed<BoardView | null>(() => {
    const current = game.value;
    // The item is read from the game: saving the word on screen gives it a dictionary entry.
    if (frozen.value) return { ...frozen.value, item: current?.items[frozen.value.index] ?? frozen.value.item };
    const item = current?.items[current.index];
    if (!current?.board || !item) return null;
    return { item, index: current.index, board: current.board, chain: current.chain, hint: current.hint, tone: "play" };
  });
  const finished = computed(() => phase.value === "ready" && view.value === null);
  const summary = computed(() => (game.value ? snakeSummary(game.value) : null));

  function remember(): void {
    if (!game.value) return;
    saveSnake({
      day: today(),
      game: game.value,
      unsent: unsent.value,
      seen,
      seenStarters,
      language: language.value,
      audio: audio.value,
      removed: removed.value,
      history: history.value,
    });
  }

  function hold(next: BoardView, ms: number | null): void {
    clearTimeout(timer);
    frozen.value = next;
    if (ms !== null) timer = setTimeout(release, ms);
  }

  /** The learner opened the finished word: it stays until they are done with it. */
  function pause(): void {
    if (frozen.value?.tone === "solved") clearTimeout(timer);
  }

  function release(): void {
    clearTimeout(timer);
    const wasMiss = frozen.value?.tone === "missed";
    frozen.value = null;
    // A miss keeps its word, so its message stays until the learner moves on.
    if (!wasMiss) status.value = { kind: "intro" };
  }

  function record(event: Extract<SnakeEvent, { type: "solved" | "skipped" }>): void {
    const { entryId, starterId } = event.item;
    const result = event.type === "solved" ? event.result : "skipped";
    const word = { item: event.item, language: game.value?.languageCode ?? "", result };
    history.value = [word, ...history.value.filter((other) => !sameWord(word, other))].slice(0, MAX_HISTORY);
    if (starterId) seenStarters = [...seenStarters.filter((id) => id !== starterId), starterId].slice(-MAX_SEEN);
    if (entryId === null) return;
    unsent.value = [...unsent.value, { entryId, result }];
    seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
    void send();
  }

  async function sendAll(): Promise<void> {
    for (let next = unsent.value[0]; next; next = unsent.value[0]) {
      try {
        await learnApi.snakeResult(next.entryId, next.result);
      } catch (error) {
        // Deleted elsewhere in the meantime: there is no schedule left to update.
        if (!(error instanceof ApiError && error.status === 404)) {
          saveFailed.value = true;
          return;
        }
      }
      unsent.value = unsent.value.slice(1);
      remember();
    }
    saveFailed.value = false;
  }

  /** One queue at a time: two would send the same word twice. */
  function send(): Promise<void> {
    sending ??= sendAll().finally(() => {
      sending = null;
    });
    return sending;
  }

  function act(action: SnakeAction): void {
    const before = view.value;
    const current = game.value;
    if (!before || !current || frozen.value) return;
    const played = playSnake(current, action);
    game.value = played.session;
    const moved = played.session.chain.length !== current.chain.length;
    const event = played.events[0];
    const valueAt = (cell: number | null) => (cell === null ? null : (before.board.cells[cell]?.value ?? null));

    if (!event) {
      if (action.type === "hint") {
        status.value = { kind: "hint", hint: valueAt(played.session.hint) ?? "" };
        remember();
      } else if (moved) {
        haptic("tick");
        // The hint or the miss it answered is behind the learner now.
        status.value = { kind: "intro" };
      }
      return;
    }
    if (event.type === "missed") {
      haptic("error");
      status.value = { kind: "missed", hint: valueAt(played.session.hint) };
      const chain = action.type === "tap" ? [...current.chain, action.cell] : current.chain;
      hold({ ...before, chain, hint: null, tone: "missed" }, MISSED_MS);
    } else if (event.type === "solved") {
      haptic("success");
      status.value = { kind: "solved", streak: played.session.streak };
      hold({ ...before, chain: event.path, hint: null, tone: "solved" }, SOLVED_MS);
      record(event);
    } else if (event.type === "skipped") {
      status.value = { kind: "answer", answer: event.item.answer };
      // No timer: the learner reads the answer at their own pace.
      hold({ ...before, chain: event.path, hint: null, tone: "answer" }, null);
      record(event);
    }
    remember();
  }

  function saveState(item: SnakeItem): SaveState {
    if (item.entryId === null) return "unsaved";
    return removed.value.includes(item.entryId) ? "removed" : "saved";
  }

  /** One change to the dictionary at a time; false when the server did not take it. */
  async function changeWord(change: () => Promise<void>): Promise<boolean> {
    if (savingWord.value) return true;
    savingWord.value = true;
    try {
      await change();
      remember();
      return true;
    } catch {
      return false;
    } finally {
      savingWord.value = false;
    }
  }

  const saveWord = ({ starterId }: SnakeItem, code: string) =>
    changeWord(async () => {
      if (!starterId) return;
      const { entryId } = await learnApi.snakeSaveStarter(starterId, code);
      const saved = (item: SnakeItem) => (item.starterId === starterId ? { ...item, entryId } : item);
      history.value = history.value.map((w) => (w.language === code ? { ...w, item: saved(w.item) } : w));
      if (game.value?.languageCode === code) game.value = { ...game.value, items: game.value.items.map(saved) };
    });

  const removeWord = ({ entryId }: SnakeItem) =>
    changeWord(async () => {
      if (entryId === null) return;
      await api.removeEntry(entryId);
      removed.value = [...removed.value, entryId];
    });

  const restoreWord = ({ entryId }: SnakeItem) =>
    changeWord(async () => {
      if (entryId === null) return;
      await api.restoreEntry(entryId);
      removed.value = removed.value.filter((id) => id !== entryId);
    });

  async function playIn(code: string): Promise<void> {
    language.value = code;
    await deal();
  }

  async function deal(): Promise<void> {
    phase.value = "loading";
    release();
    // Sent first: the server picks the next words by the schedule these results change.
    await send();
    try {
      const dealt = await learnApi.snakeGame({ seen, seenStarters, language: language.value });
      game.value = dealt.game;
      audio.value = dealt.audio;
      phase.value = dealt.game ? "ready" : "empty";
      remember();
    } catch {
      phase.value = "failed";
    }
  }

  async function open(): Promise<void> {
    const saved = loadSnake();
    if (saved) {
      unsent.value = saved.unsent;
      language.value = saved.language;
      removed.value = saved.removed ?? [];
      audio.value = saved.audio ?? "off";
      history.value = historyOf(saved);
      if (saved.day === today()) {
        seen = saved.seen;
        seenStarters = saved.seenStarters ?? [];
        if (saved.game.board) {
          game.value = saved.game;
          phase.value = "ready";
          void send();
          return;
        }
      }
    }
    await deal();
  }

  onScopeDispose(() => clearTimeout(timer));

  return {
    act,
    audio,
    deal,
    finished,
    game,
    history,
    language,
    next: release,
    open,
    pause,
    phase,
    playIn,
    removeWord,
    restoreWord,
    saveFailed,
    saveState,
    saveWord,
    savingWord,
    send,
    status,
    summary,
    unsent,
    view,
  };
}
