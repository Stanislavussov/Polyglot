import {
  type FeedItem,
  type FeedSession,
  feedEaten,
  feedFallSeconds,
  feedFinished,
  playFeed,
} from "@polyglot/core/word-feed";
import { type SnakeAction, type SnakeSession, snakeItemLang } from "@polyglot/core/word-snake";
import type { SaveState } from "../lib/save-button";
import type { AudioAccess, FirstWords as DealtWords } from "../lib/types";
import type { Api } from "./api";
import type { FeedView } from "./feed-game";
import { createGameVoice, type GameVoicePorts } from "./game-voice";
import {
  createGameWords,
  type GameWordIn,
  type GameWordsPorts,
  gameWordKey,
  type WordChange,
  type WordsInList,
} from "./game-words";
import type { Haptics } from "./ports";
import { type BoardView, createSnakeBoard, type SnakeStatus } from "./snake-board";
import { createStore, type Store } from "./store";

const FED_MS = 950;

export interface FirstWordsState {
  feed: FeedSession | null;
  snake: SnakeSession | null;
  audio: AudioAccess;
  /** The word just fed stays on screen for a moment while the engine is already on the next one. */
  frozen: FeedView | null;
  /** The last picture stays while its step slides away, instead of an empty card. */
  lastFed: FeedView | null;
  lastBoard: BoardView | null;
  met: readonly FeedItem[];
  /** Words the server did not take: they offer to be saved again. */
  refused: readonly string[];
  /** The word the last removal or return did not go through for. */
  failed: string | null;
}

/**
 * The two short games of onboarding over the same few words: first recognised, then spelled. The rules are the engines'
 * own. Nothing is sent to the learner's review: a word seen a minute ago says nothing about knowing it. Every word met
 * goes to the dictionary by itself, shown as kept at once.
 */
export interface FirstWords extends Store<FirstWordsState> {
  deal: (words: DealtWords, audio: AudioAccess) => void;
  /** For the first touch with the sound on: iOS lets later words sound only once a finger has started one. */
  wakeVoice: () => void;
  feedView: () => FeedView | null;
  feedOver: () => boolean;
  /** `choice` is the option given to the monster, or null when the right one hit the ground. */
  play: (choice: number | null) => void;
  goOn: () => void;
  streak: () => number;
  /** How long a sweet falls. */
  seconds: () => number;
  /** From 0, hungry, to 1, full. */
  fullness: () => number;
  snakeView: () => BoardView | null;
  snakeLang: () => string;
  /** The last word is spelled, and still on show. */
  lastSpelled: () => boolean;
  snakeOver: () => boolean;
  status: () => SnakeStatus;
  act: (action: SnakeAction) => void;
  words: WordsInList;
  stop: () => void;
}

interface FirstWordsPorts extends Omit<GameVoicePorts, "gameSwitches">, GameWordsPorts {
  api: GameVoicePorts["api"] & GameWordsPorts["api"] & Pick<Api, "saveFirstWord">;
  haptics: Haptics;
}

export function createFirstWords(ports: FirstWordsPorts, sounds: Store<{ voice: boolean }>): FirstWords {
  const { api, haptics, speakers } = ports;
  const { get, set, subscribe } = createStore<FirstWordsState>({
    feed: null,
    snake: null,
    audio: "off",
    frozen: null,
    lastFed: null,
    lastBoard: null,
    met: [],
    refused: [],
    failed: null,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<unknown> = Promise.resolve();
  let voiceAwake = false;

  const voice = createGameVoice({ api, speakers, gameSwitches: sounds }, () => get().audio, prepareVoice);
  const kept = createGameWords(ports, {
    game: null,
    saveStarter: api.saveFirstWord,
    onSaved: (starterId, lang, entryId) =>
      set({
        met: get().met.map((item) =>
          item.starterId === starterId && item.lang === lang ? { ...item, entryId } : item,
        ),
      }),
    remember: () => undefined,
  });
  const board = createSnakeBoard(ports, {
    game: () => get().snake,
    play: (snake) => set({ snake }),
    onAnswered({ item }) {
      const { snake } = get();
      if (snake) void voice.say({ ...item, lang: snakeItemLang(snake, item) });
    },
  });
  // Set also when nothing is left on the board: whoever waits for the end of the spelling hears of it here.
  const leaveBoard = board.subscribe(() => set({ lastBoard: board.view() ?? get().lastBoard }));

  function playing(): FeedView | null {
    const { feed, frozen } = get();
    if (frozen) return frozen;
    const item = feed?.items[feed.index];
    if (!feed || !item || feedFinished(feed)) return null;
    return { item, index: feed.index, tone: "play", choice: null };
  }

  function prepareVoice(): void {
    const now = playing();
    if (now) voice.prepare(now.item);
  }

  /** `now`: another word, or another picture of the same one. */
  function show(now: Partial<FirstWordsState>): void {
    set(now);
    const lastFed = playing();
    if (lastFed) set({ lastFed });
    prepareVoice();
  }

  async function keep(item: FeedItem): Promise<void> {
    const key = gameWordKey(item);
    const { failed, refused } = get();
    set({ refused: refused.filter((known) => known !== key), failed: failed === key ? null : failed });
    const done = kept.save([item]).then((isKept) => {
      if (!isKept) set({ refused: [...get().refused, key] });
    });
    saving = done;
    await done;
  }

  function goOn(): void {
    clearTimeout(timer);
    show({ frozen: null });
  }

  const find = (word: GameWordIn) => get().met.find((known) => gameWordKey(known) === gameWordKey(word));
  async function change(word: GameWordIn, how: WordChange): Promise<void> {
    const item = find(word);
    if (!item) return;
    if (how === "save") return keep(item);
    // Pressed while the word is still on its way: only then does it get the entry to take out.
    await saving;
    const now = find(word) ?? item;
    await kept.change(now, how);
    set({ failed: kept.hasFailed(now) ? gameWordKey(now) : null });
  }
  function stateOf(word: GameWordIn): SaveState {
    if (word.entryId !== null) return kept.stateOf(word);
    return get().refused.includes(gameWordKey(word)) ? "unsaved" : "saved";
  }

  return {
    get,
    subscribe,
    deal(dealt, audio) {
      clearTimeout(timer);
      board.clear();
      set({ snake: dealt.snake, lastBoard: null });
      show({ frozen: null, audio, feed: dealt.feed });
      set({ lastBoard: board.view() });
    },
    wakeVoice() {
      if (voiceAwake || !sounds.get().voice || get().audio !== "ok") return;
      voiceAwake = true;
      voice.unlock();
    },
    feedView: () => playing() ?? get().lastFed,
    feedOver: () => get().feed !== null && playing() === null,
    play(choice) {
      const { feed, met } = get();
      const before = playing();
      if (!feed || before?.tone !== "play") return;
      const { event, session } = playFeed(feed, choice);
      if (!event) return;
      const { item, type } = event;
      show({ feed: session, frozen: { ...before, tone: type, choice } });
      void voice.say(item);
      haptics.play(type === "fed" ? "success" : "error");
      if (!item.returned) {
        set({ met: [...met.filter((known) => gameWordKey(known) !== gameWordKey(item)), item] });
        void keep(item);
      }
      if (type === "fed") timer = setTimeout(goOn, FED_MS);
    },
    goOn,
    streak: () => get().feed?.streak ?? 0,
    seconds() {
      const { feed } = get();
      return feed ? feedFallSeconds(feed) : 0;
    },
    fullness() {
      const { feed } = get();
      return feed ? feedEaten(feed) / feed.goal : 0;
    },
    snakeView: () => board.view() ?? get().lastBoard,
    snakeLang() {
      const { snake } = get();
      const now = board.view() ?? get().lastBoard;
      return snake && now ? snakeItemLang(snake, now.item) : "";
    },
    lastSpelled: () => get().snake?.board === null,
    snakeOver: () => get().snake !== null && board.view() === null,
    status: () => board.get().status,
    act: board.act,
    words: {
      busy: kept.busy,
      forgetFailure: () => set({ failed: null }),
      stateOf,
      hasFailed(word) {
        const { failed, refused } = get();
        return (failed ?? refused[0] ?? null) === gameWordKey(word);
      },
      keep: (word) => change(word, stateOf(word) === "removed" ? "restore" : "save"),
      change,
    },
    stop() {
      clearTimeout(timer);
      leaveBoard();
      board.stop();
      voice.close();
    },
  };
}
