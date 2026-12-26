import {
  ALL_LANGUAGES,
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
  snakeItemLang,
  snakeSummary,
  spelledText,
} from "@polyglot/core/word-snake";
import type { DayStage } from "../lib/path-stage";
import type { AudioAccess } from "../lib/types";
import { createGameVoice, type GameVoicePorts } from "./game-voice";
import { createGameWords, type GameWords, type GameWordsPorts } from "./game-words";
import { dayKey, keep } from "./kept";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import { type MissedWords, takeMissed } from "./missed-words";
import type { Outbox } from "./outbox";
import type { DeviceStorage, Haptics } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { type HistoryWord, historyOf, loadSnake, type SavedSnake, SNAKE_KEY } from "./snake-store";
import { createStore, type Store } from "./store";

/** Long enough to enjoy the finished word, short enough to keep the pace. */
const SOLVED_MS = 1100;
const MISSED_MS = 450;
/** Time to read a skipped word; "Next" cuts it short, opening the word stops it. */
const ANSWER_MS = 2500;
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

type SnakeStatus =
  | { kind: "intro" }
  | { kind: "missed"; hint: string | null }
  | { kind: "hint"; hint: string }
  | { kind: "solved"; streak: number }
  | { kind: "answer"; answer: string };

export interface SnakeState {
  phase: "loading" | "failed" | "empty" | "ready";
  game: SnakeSession | null;
  /** The board just played stays on screen for a moment while the engine is already on the next word. */
  frozen: BoardView | null;
  status: SnakeStatus;
  audio: AudioAccess;
  /** The one the learner picked, in this visit or an earlier one. */
  language: string | undefined;
  /** Finished words, the latest first. */
  history: readonly HistoryWord[];
}

interface SnakePorts extends GameVoicePorts, GameWordsPorts {
  api: GameVoicePorts["api"] & GameWordsPorts["api"];
  learnApi: Pick<LearnApi, "snakeGame" | "snakeSaveStarter">;
  haptics: Haptics;
  language: Pick<Language, "t">;
  outbox: Pick<Outbox, "flush">;
  practice: Practice;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
}

export interface SnakeGame extends Store<SnakeState> {
  words: GameWords;
  open: () => Promise<void>;
  deal: () => Promise<void>;
  playIn: (language: string) => Promise<void>;
  act: (action: SnakeAction) => void;
  /** From the word on show to the next one. */
  next: () => void;
  /** The learner opened the word on show: it stays until they are done with it. */
  pause: () => void;
  /** For the first touch or key press with the sound on. */
  wakeVoice: () => void;
  view: () => BoardView | null;
  /** Of the word on the board. */
  itemLang: () => string;
  /** What the snake spells so far. */
  built: () => string;
  /** Whether it is a phrase, and new to the learner. */
  kind: () => string;
  message: () => string;
  /** Words of other languages stay kept, but out of a game played in one. */
  history: () => readonly HistoryWord[];
  finished: () => boolean;
  results: () => HistoryWord[];
  /** Not built without help, as the count of the summary says it. */
  missed: () => SnakeItem[];
  /** What an empty game was asked for. */
  emptyLanguage: () => string | undefined;
  stop: () => void;
}

export const summaryOf = ({ game }: SnakeState) => (game ? snakeSummary(game) : null);

/**
 * One visit to the word game. The rules run here, on the device, through the core engine; the server deals the words and
 * takes each result as a review. `stage`: opened from the day's plan, in its language, until the learner picks another;
 * their own choice stays as it was.
 */
export function createSnakeGame(ports: SnakePorts, stage: DayStage | null = null): SnakeGame {
  const { haptics, language, learnApi, outbox, practice, settings, storage } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<SnakeState>({
    phase: "loading",
    game: null,
    frozen: null,
    status: { kind: "intro" },
    audio: "off",
    language: undefined,
    history: [],
  });
  let ofPlan = stage?.lang;
  let seen: number[] = [];
  let seenStarters: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Words missed in another game, until they are dealt. */
  let missedElsewhere: MissedWords | null = null;
  /** The last wrong try at the word being played. */
  let wrongTry: string | undefined;
  let voiceAwake = false;
  const voice = createGameVoice(ports, () => get().audio, prepareVoice);

  const words = createGameWords(ports, {
    game: "snake",
    onSaved(starterId, lang, entryId) {
      const saved = (item: SnakeItem) => (item.starterId === starterId ? { ...item, entryId } : item);
      const { game, history } = get();
      set({
        history: history.map((word) => (word.language === lang ? { ...word, item: saved(word.item) } : word)),
        game: game && {
          ...game,
          items: game.items.map((item) => (snakeItemLang(game, item) === lang ? saved(item) : item)),
        },
      });
    },
    remember,
  });

  const spoken = ({ entryId, starterId }: SnakeItem, lang: string) => ({ entryId, starterId, lang });

  function view(): BoardView | null {
    const { frozen, game } = get();
    // The item is read from the game: saving the word on screen gives it a dictionary entry.
    if (frozen) return { ...frozen, item: game?.items[frozen.index] ?? frozen.item };
    const item = game?.items[game.index];
    if (!game?.board || !item) return null;
    return { item, index: game.index, board: game.board, chain: game.chain, hint: game.hint, tone: "play" };
  }

  /** The word of the next board is fetched while the finished one is still on show. */
  function prepareVoice(): void {
    const { game } = get();
    const item = game?.items[game.index];
    if (game && item) voice.prepare(spoken(item, snakeItemLang(game, item)));
  }

  function remember(): void {
    const { audio, game, history, language: picked } = get();
    if (!game) return;
    keep(storage, SNAKE_KEY, {
      day: dayKey(),
      game,
      seen,
      seenStarters,
      language: picked,
      audio,
      removed: words.get().removed,
      history: [...history],
    } satisfies SavedSnake);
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

  function record(event: Extract<SnakeEvent, { type: "solved" | "skipped" }>, misses: number): void {
    const { game, history } = get();
    const { entryId, starterId } = event.item;
    const result = event.type === "solved" ? event.result : "skipped";
    const word = { item: event.item, language: game ? snakeItemLang(game, event.item) : "", result };
    void voice.say(spoken(event.item, word.language));
    set({ history: [word, ...history.filter((other) => !sameWord(word, other))].slice(0, MAX_HISTORY) });
    if (starterId) seenStarters = [...seenStarters.filter((id) => id !== starterId), starterId].slice(-MAX_SEEN);
    practice.answer(
      { entryId, starterId, lang: word.language },
      { game: "snake", result, practice: event.practice, misses, ...(wrongTry ? { given: wrongTry } : {}) },
    );
    wrongTry = undefined;
    if (entryId === null) return;
    seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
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
    const current = get().game;
    if (!before || !current) return;
    const played = playSnake(current, action);
    set({ game: played.session });
    const { chain, hint } = played.session;
    const moved = chain.length !== current.chain.length || chain.some((cell, i) => cell !== current.chain[i]);
    const event = played.events[0];
    const valueAt = (cell: number | null) => (cell === null ? null : (before.board.cells[cell]?.value ?? null));

    if (!event) {
      if (action.type === "hint") {
        set({ status: { kind: "hint", hint: valueAt(hint) ?? "" } });
        remember();
      } else if (moved || hint !== current.hint) {
        if (moved) haptics.play("tick");
        // The hint or the miss it answered is behind the learner now.
        set({ status: { kind: "intro" } });
      }
      return;
    }
    if (current.results.length === 0 && current.misses === 0) practice.step("snake", "started");
    if (played.events.some(({ type }) => type === "finished")) practice.step("snake", "finished");
    if (event.type === "missed") {
      haptics.play("error");
      const tried = action.type === "tap" ? [...current.chain, action.cell] : current.chain;
      wrongTry = tried.map(valueAt).join("");
      set({ status: { kind: "missed", hint: valueAt(hint) } });
      hold({ ...before, chain: tried, hint: null, tone: "missed" }, MISSED_MS);
    } else if (event.type === "solved") {
      haptics.play("success");
      set({ status: { kind: "solved", streak: played.session.streak } });
      hold({ ...before, chain: event.path, hint: null, tone: "solved" }, SOLVED_MS);
      record(event, current.misses);
    } else if (event.type === "skipped") {
      set({ status: { kind: "answer", answer: event.item.answer } });
      hold({ ...before, chain: event.path, hint: null, tone: "answer" }, ANSWER_MS);
      record(event, current.misses);
    }
    remember();
    if (played.session.board !== current.board) prepareVoice();
  }

  async function deal(): Promise<void> {
    set({ phase: "loading" });
    release();
    wrongTry = undefined;
    // Sent first: the server picks the next words by the schedule these results change.
    await outbox.flush();
    try {
      const again = missedElsewhere && {
        again: missedElsewhere.again,
        againStarters: missedElsewhere.againStarters,
      };
      const { audio, game } = await learnApi.snakeGame({
        seen,
        seenStarters,
        ...again,
        language: ofPlan ?? get().language,
      });
      missedElsewhere = null;
      set({ game, audio, phase: game ? "ready" : "empty" });
      prepareVoice();
      remember();
    } catch {
      set({ phase: "failed" });
    }
  }

  /** A kept game goes on only while it is still in the languages of Settings: one dropped since then, or a clue in another language, asks for a new deal. */
  function stillFits(game: SnakeSession): boolean {
    const current = settings.get().settings;
    if (!current) return true;
    return game.items.every(
      (item) =>
        current.learningLangs.includes(snakeItemLang(game, item)) &&
        (!item.clueLang || item.clueLang === current.nativeLang),
    );
  }

  /** False: nothing kept can be played on. Yesterday's game is not: other words are due today. */
  function resume(saved: SavedSnake): boolean {
    if (saved.unsent?.length) {
      practice.adopt("snake", saved.unsent);
      keep(storage, SNAKE_KEY, { ...saved, unsent: [] });
    }
    words.resume(saved.removed ?? []);
    set({ language: saved.language, audio: saved.audio ?? "off", history: historyOf(saved) });
    if (saved.day !== dayKey()) return false;
    seen = saved.seen;
    seenStarters = saved.seenStarters ?? [];
    const ofThisPlan = !ofPlan || saved.game.languageCode === ofPlan;
    if (missedElsewhere || !saved.game.board || !stillFits(saved.game) || !ofThisPlan) return false;
    set({ game: saved.game, phase: "ready" });
    prepareVoice();
    void outbox.flush();
    return true;
  }

  function itemLang(): string {
    const shown = view();
    const { game } = get();
    return game && shown ? snakeItemLang(game, shown.item) : "";
  }

  function built(): string {
    const shown = view();
    if (!shown) return "";
    return spelledText(
      shown.item,
      shown.chain.flatMap((cell) => shown.board.cells[cell] ?? []),
    );
  }

  function results(): HistoryWord[] {
    const { game } = get();
    if (!game) return [];
    return game.items.map((item, i) => ({
      item,
      language: snakeItemLang(game, item),
      result: game.results[i] ?? "skipped",
    }));
  }

  return {
    get,
    subscribe,
    words,
    async open() {
      const saved = loadSnake(storage);
      missedElsewhere = takeMissed(storage, "snake");
      if (saved && resume(saved)) return;
      if (missedElsewhere) set({ language: missedElsewhere.language });
      await deal();
    },
    deal,
    async playIn(picked) {
      set({ language: picked });
      ofPlan = undefined;
      await deal();
    },
    act,
    next: release,
    pause() {
      const { frozen } = get();
      if (frozen && frozen.tone !== "missed") clearTimeout(timer);
    },
    wakeVoice() {
      // Once is enough, and once more would cut the word being said.
      if (voiceAwake || !ports.gameSwitches.get().voice || get().audio !== "ok") return;
      voiceAwake = true;
      voice.unlock();
    },
    view,
    itemLang,
    built,
    kind() {
      const item = view()?.item;
      if (!item) return "";
      const isNew = words.stateOf(item) === "unsaved";
      return [
        item.kind === "phrasal_verb" && t("web.snake.phrasalVerb"),
        item.kind === "expression" && t("web.snake.phrase"),
        isNew && t("web.games.newWord"),
      ]
        .filter(Boolean)
        .join(" · ");
    },
    message() {
      const { status } = get();
      switch (status.kind) {
        case "intro":
          return built() ? "" : t("web.snake.intro");
        case "missed":
          return status.hint ? t("web.snake.missedHint", { next: status.hint }) : t("web.snake.missed");
        case "hint":
          return t("web.snake.nextTile", { next: status.hint });
        case "solved":
          return status.streak > 1 ? t("web.snake.solvedStreak", { count: status.streak }) : t("web.snake.solved");
        case "answer":
          return t("web.snake.answer", { answer: status.answer });
      }
    },
    history() {
      const { game, history } = get();
      const playing = game?.languageCode;
      return !playing || playing === ALL_LANGUAGES ? history : history.filter((word) => word.language === playing);
    },
    finished: () => get().phase === "ready" && view() === null,
    results,
    missed: () =>
      results().flatMap(({ item, result }) => (result !== "solved" && words.stateOf(item) !== "removed" ? [item] : [])),
    emptyLanguage: () => get().language ?? settings.get().settings?.learningLangs[0],
    stop() {
      clearTimeout(timer);
      voice.close();
    },
  };
}
