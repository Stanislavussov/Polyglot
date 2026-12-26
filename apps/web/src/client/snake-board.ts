import {
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
  spelledText,
} from "@polyglot/core/word-snake";
import type { Language } from "./language";
import type { Haptics } from "./ports";
import { createStore, type Store } from "./store";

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

interface BoardOptions {
  /** The game itself belongs to whoever dealt it. */
  game: () => SnakeSession | null;
  play: (game: SnakeSession) => void;
  /** The very first answer of the game, right or wrong. */
  onStarted?: () => void;
  onAnswered: (event: PlayedEvent, misses: number, wrongTry: string | undefined) => void;
  /** With the last word answered, which is still on show. */
  onFinished?: () => void;
  /** Something worth keeping has changed. */
  onChanged?: () => void;
}

interface SnakeBoardState {
  /** The board just played stays on screen for a moment while the engine is already on the next word. */
  frozen: BoardView | null;
  status: SnakeStatus;
}

/** One game on the letter board, wherever it is dealt from: the moves, and how long an answer stays on show. */
export interface SnakeBoard extends Store<SnakeBoardState> {
  view: () => BoardView | null;
  act: (action: SnakeAction) => void;
  /** From the word on show to the next one. */
  release: () => void;
  /** The learner opened the word on show: it stays until they are done with it. */
  pause: () => void;
  /** Before another game is dealt. */
  clear: () => void;
  stop: () => void;
}

export function createSnakeBoard({ haptics }: { haptics: Haptics }, options: BoardOptions): SnakeBoard {
  const { get, set, subscribe } = createStore<SnakeBoardState>({ frozen: null, status: { kind: "intro" } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The last wrong try at the word being played. */
  let wrongTry: string | undefined;

  function view(): BoardView | null {
    const { frozen } = get();
    const game = options.game();
    // The item is read from the game: saving the word on screen gives it a dictionary entry.
    if (frozen) return { ...frozen, item: game?.items[frozen.index] ?? frozen.item };
    const item = game?.items[game.index];
    if (!game?.board || !item) return null;
    return { item, index: game.index, board: game.board, chain: game.chain, hint: game.hint, tone: "play" };
  }

  function hold(next: BoardView, ms: number): void {
    clearTimeout(timer);
    set({ frozen: next });
    timer = setTimeout(release, ms);
  }

  function release(): void {
    clearTimeout(timer);
    // A miss keeps its word, so its message stays until the learner moves on.
    if (get().frozen?.tone !== "missed") set({ status: { kind: "intro" } });
    set({ frozen: null });
  }

  function answer(event: PlayedEvent, misses: number): void {
    options.onAnswered(event, misses, wrongTry);
    wrongTry = undefined;
  }

  function act(action: SnakeAction): void {
    const { frozen } = get();
    if (frozen?.tone === "missed") {
      // A new try begins at once: a swallowed "start" would leave the drag without its first letter, another miss.
      release();
    } else if (frozen) {
      if (action.type === "tap" || action.type === "skip") release();
      return;
    }
    const before = view();
    const current = options.game();
    if (!before || !current) return;
    const played = playSnake(current, action);
    // Held first: with the last word out of the game and not yet on show, the game would look over for a moment.
    const show = (next: BoardView, ms: number) => {
      hold(next, ms);
      options.play(played.session);
    };
    const { chain, hint } = played.session;
    const moved = chain.length !== current.chain.length || chain.some((cell, i) => cell !== current.chain[i]);
    const event = played.events[0];
    const valueAt = (cell: number | null) => (cell === null ? null : (before.board.cells[cell]?.value ?? null));

    if (!event) {
      options.play(played.session);
      if (action.type === "hint") {
        set({ status: { kind: "hint", hint: valueAt(hint) ?? "" } });
        options.onChanged?.();
      } else if (moved || hint !== current.hint) {
        if (moved) haptics.play("tick");
        // The hint or the miss it answered is behind the learner now.
        set({ status: { kind: "intro" } });
      }
      return;
    }
    if (current.results.length === 0 && current.misses === 0) options.onStarted?.();
    if (played.events.some(({ type }) => type === "finished")) options.onFinished?.();
    if (event.type === "missed") {
      haptics.play("error");
      const tried = action.type === "tap" ? [...current.chain, action.cell] : current.chain;
      wrongTry = tried.map(valueAt).join("");
      set({ status: { kind: "missed", hint: valueAt(hint) } });
      show({ ...before, chain: tried, hint: null, tone: "missed" }, MISSED_MS);
    } else if (event.type === "solved") {
      haptics.play("success");
      set({ status: { kind: "solved", streak: played.session.streak } });
      show({ ...before, chain: event.path, hint: null, tone: "solved" }, SOLVED_MS);
      answer(event, current.misses);
    } else if (event.type === "skipped") {
      set({ status: { kind: "answer", answer: event.item.answer } });
      show({ ...before, chain: event.path, hint: null, tone: "answer" }, ANSWER_MS);
      answer(event, current.misses);
    }
    options.onChanged?.();
  }

  return {
    get,
    subscribe,
    view,
    act,
    release,
    pause() {
      const { frozen } = get();
      if (frozen && frozen.tone !== "missed") clearTimeout(timer);
    },
    clear() {
      release();
      wrongTry = undefined;
    },
    stop: () => clearTimeout(timer),
  };
}

/** What the snake spells so far. */
export function builtWord(view: BoardView | null): string {
  if (!view) return "";
  return spelledText(
    view.item,
    view.chain.flatMap((cell) => view.board.cells[cell] ?? []),
  );
}

export function snakeMessage({ t }: Pick<Language, "t">, status: SnakeStatus, built: string): string {
  switch (status.kind) {
    case "intro":
      return built ? "" : t("web.snake.intro");
    case "missed":
      return status.hint ? t("web.snake.missedHint", { next: status.hint }) : t("web.snake.missed");
    case "hint":
      return t("web.snake.nextTile", { next: status.hint });
    case "solved":
      return status.streak > 1 ? t("web.snake.solvedStreak", { count: status.streak }) : t("web.snake.solved");
    case "answer":
      return t("web.snake.answer", { answer: status.answer });
  }
}
