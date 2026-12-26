import {
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
} from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, type ShallowRef, shallowRef } from "vue";
import { haptic } from "./haptics";

/** Long enough to enjoy the finished word, short enough to keep the pace. */
const SOLVED_MS = 1100;
const MISSED_MS = 450;
/** Time to read a skipped word; "Next" cuts it short, opening the word stops it. */
const ANSWER_MS = 2500;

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

export type PlayedEvent = Extract<SnakeEvent, { type: "solved" | "skipped" }>;

interface BoardEvents {
  /** The very first answer of the game, right or wrong. */
  started?: () => void;
  answered: (event: PlayedEvent, misses: number, wrongTry: string | undefined) => void;
  /** With the last word answered, which is still on show. */
  finished?: () => void;
  /** Something worth keeping has changed. */
  changed?: () => void;
}

/** One game on the letter board, wherever it is dealt from: the moves, and how long an answer stays on show. */
export function useSnakeBoard(game: ShallowRef<SnakeSession | null>, events: BoardEvents) {
  // The board just played stays on screen for a moment while the engine is already on the next word.
  const frozen = shallowRef<BoardView | null>(null);
  const status = ref<SnakeStatus>({ kind: "intro" });
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The last wrong try at the word being played. */
  let wrongTry: string | undefined;

  const view = computed<BoardView | null>(() => {
    const current = game.value;
    // The item is read from the game: saving the word on screen gives it a dictionary entry.
    if (frozen.value) return { ...frozen.value, item: current?.items[frozen.value.index] ?? frozen.value.item };
    const item = current?.items[current.index];
    if (!current?.board || !item) return null;
    return { item, index: current.index, board: current.board, chain: current.chain, hint: current.hint, tone: "play" };
  });

  function hold(next: BoardView, ms: number): void {
    clearTimeout(timer);
    frozen.value = next;
    timer = setTimeout(release, ms);
  }

  /** The learner opened the word on show: it stays until they are done with it. */
  function pause(): void {
    if (frozen.value && frozen.value.tone !== "missed") clearTimeout(timer);
  }

  function release(): void {
    clearTimeout(timer);
    const wasMiss = frozen.value?.tone === "missed";
    frozen.value = null;
    // A miss keeps its word, so its message stays until the learner moves on.
    if (!wasMiss) status.value = { kind: "intro" };
  }

  /** Before another game is dealt. */
  function clear(): void {
    release();
    wrongTry = undefined;
  }

  function answer(event: PlayedEvent, misses: number): void {
    events.answered(event, misses, wrongTry);
    wrongTry = undefined;
  }

  function act(action: SnakeAction): void {
    if (frozen.value?.tone === "missed") {
      // A new try begins at once: a swallowed "start" would leave the drag without its first letter, another miss.
      release();
    } else if (frozen.value) {
      if (action.type === "tap" || action.type === "skip") release();
      return;
    }
    const before = view.value;
    const current = game.value;
    if (!before || !current) return;
    const played = playSnake(current, action);
    game.value = played.session;
    const { chain, hint } = played.session;
    const moved = chain.length !== current.chain.length || chain.some((cell, i) => cell !== current.chain[i]);
    const event = played.events[0];
    const valueAt = (cell: number | null) => (cell === null ? null : (before.board.cells[cell]?.value ?? null));

    if (!event) {
      if (action.type === "hint") {
        status.value = { kind: "hint", hint: valueAt(hint) ?? "" };
        events.changed?.();
      } else if (moved || hint !== current.hint) {
        if (moved) haptic("tick");
        // The hint or the miss it answered is behind the learner now.
        status.value = { kind: "intro" };
      }
      return;
    }
    if (current.results.length === 0 && current.misses === 0) events.started?.();
    if (played.events.some(({ type }) => type === "finished")) events.finished?.();
    if (event.type === "missed") {
      haptic("error");
      status.value = { kind: "missed", hint: valueAt(hint) };
      const tried = action.type === "tap" ? [...current.chain, action.cell] : current.chain;
      wrongTry = tried.map(valueAt).join("");
      hold({ ...before, chain: tried, hint: null, tone: "missed" }, MISSED_MS);
    } else if (event.type === "solved") {
      haptic("success");
      status.value = { kind: "solved", streak: played.session.streak };
      hold({ ...before, chain: event.path, hint: null, tone: "solved" }, SOLVED_MS);
      answer(event, current.misses);
    } else if (event.type === "skipped") {
      status.value = { kind: "answer", answer: event.item.answer };
      hold({ ...before, chain: event.path, hint: null, tone: "answer" }, ANSWER_MS);
      answer(event, current.misses);
    }
    events.changed?.();
  }

  onScopeDispose(() => clearTimeout(timer));

  return { act, clear, pause, release, status, view };
}
