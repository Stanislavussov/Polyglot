import {
  ALL_LANGUAGES,
  type SnakeAction,
  type SnakeItem,
  type SnakeSession,
  snakeItemLang,
  snakeSummary,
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
import {
  type BoardView,
  builtWord,
  createSnakeBoard,
  type PlayedEvent,
  type SnakeStatus,
  snakeMessage,
} from "./snake-board";
import { type HistoryWord, historyOf, loadSnake, type SavedSnake, SNAKE_KEY } from "./snake-store";
import { createStore, type Store } from "./store";

/** The server takes at most this many. */
const MAX_SEEN = 200;
const MAX_HISTORY = 200;

const sameWord = (a: HistoryWord, b: HistoryWord) =>
  a.language === b.language && a.item.answer.toLowerCase() === b.item.answer.toLowerCase();

export interface SnakeState {
  phase: "loading" | "failed" | "empty" | "ready";
  game: SnakeSession | null;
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
  status: () => SnakeStatus;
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
  const { language, learnApi, outbox, practice, settings, storage } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<SnakeState>({
    phase: "loading",
    game: null,
    audio: "off",
    language: undefined,
    history: [],
  });
  let ofPlan = stage?.lang;
  let seen: number[] = [];
  let seenStarters: string[] = [];
  /** Words missed in another game, until they are dealt. */
  let missedElsewhere: MissedWords | null = null;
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

  const board = createSnakeBoard(ports, {
    game: () => get().game,
    play: (game) => set({ game }),
    onStarted: () => practice.step("snake", "started"),
    onAnswered: record,
    onFinished: () => practice.step("snake", "finished"),
    onChanged: remember,
  });
  const { view } = board;
  const built = () => builtWord(view());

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

  function record(event: PlayedEvent, misses: number, wrongTry: string | undefined): void {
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
    if (entryId === null) return;
    seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
  }

  function act(action: SnakeAction): void {
    const before = get().game?.board;
    board.act(action);
    if (get().game?.board !== before) prepareVoice();
  }

  async function deal(): Promise<void> {
    set({ phase: "loading" });
    board.clear();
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
        ...(stage?.task === "review" ? { learnt: true } : {}),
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
    next: board.release,
    pause: board.pause,
    wakeVoice() {
      // Once is enough, and once more would cut the word being said.
      if (voiceAwake || !ports.gameSwitches.get().voice || get().audio !== "ok") return;
      voiceAwake = true;
      voice.unlock();
    },
    view,
    status: () => board.get().status,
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
    message: () => snakeMessage(language, board.get().status, built()),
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
      board.stop();
      voice.close();
    },
  };
}
