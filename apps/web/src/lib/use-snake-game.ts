import {
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
  snakeSummary,
} from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { ApiError } from "./api";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import { loadSnake, type PlayedWord, saveSnake, today } from "./snake-store";

/** Long enough to enjoy the finished word, short enough to keep the pace. */
const SOLVED_MS = 1100;
const MISSED_MS = 450;
/** The server takes at most this many. */
const MAX_SEEN = 200;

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
  let seen: number[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending: Promise<void> | null = null;

  const view = computed<BoardView | null>(() => {
    if (frozen.value) return frozen.value;
    const current = game.value;
    const item = current?.items[current.index];
    if (!current?.board || !item) return null;
    return { item, index: current.index, board: current.board, chain: current.chain, hint: current.hint, tone: "play" };
  });
  const finished = computed(() => phase.value === "ready" && view.value === null);
  const summary = computed(() => (game.value ? snakeSummary(game.value) : null));

  function remember(): void {
    if (game.value) saveSnake({ day: today(), game: game.value, unsent: unsent.value, seen });
  }

  function hold(next: BoardView, ms: number | null): void {
    clearTimeout(timer);
    frozen.value = next;
    if (ms !== null) timer = setTimeout(release, ms);
  }

  function release(): void {
    clearTimeout(timer);
    const wasMiss = frozen.value?.tone === "missed";
    frozen.value = null;
    // A miss keeps its word, so its message stays until the learner moves on.
    if (!wasMiss) status.value = { kind: "intro" };
  }

  function record(event: Extract<SnakeEvent, { type: "solved" | "skipped" }>): void {
    const { entryId } = event.item;
    if (entryId === null) return;
    const result = event.type === "solved" ? event.result : "skipped";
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

  async function deal(): Promise<void> {
    phase.value = "loading";
    release();
    // Sent first: the server picks the next words by the schedule these results change.
    await send();
    try {
      const { game: dealt } = await learnApi.snakeGame(seen);
      game.value = dealt;
      phase.value = dealt ? "ready" : "empty";
      remember();
    } catch {
      phase.value = "failed";
    }
  }

  async function open(): Promise<void> {
    const saved = loadSnake();
    if (saved) {
      unsent.value = saved.unsent;
      if (saved.day === today()) {
        seen = saved.seen;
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

  return { act, deal, finished, game, next: release, open, phase, saveFailed, send, status, summary, unsent, view };
}
