import {
  ALL_LANGUAGES,
  playSnake,
  type SnakeAction,
  type SnakeEvent,
  type SnakeItem,
  type SnakeSession,
  snakeItemLang,
  snakeSummary,
} from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { useGameVoice } from "./game-voice";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import { type MissedWords, takeMissed } from "./missed-words";
import { answersStuck, flushOutbox } from "./outbox";
import type { DayStage } from "./path-stage";
import { adoptUnsent, practiceAnswer, practiceStep } from "./practice-log";
import { settings } from "./settings-store";
import { type HistoryWord, historyOf, loadSnake, saveSnake, today } from "./snake-store";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";
import { gameVoiceOn } from "./word-game-settings";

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

/** A kept game goes on only while it is still in the languages of Settings: one dropped since then, or a clue in another language, asks for a new deal. */
function stillFits(game: SnakeSession): boolean {
  const current = settings.value;
  if (!current) return true;
  return game.items.every(
    (item) =>
      current.learningLangs.includes(snakeItemLang(game, item)) &&
      (!item.clueLang || item.clueLang === current.nativeLang),
  );
}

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
 * server deals the words and takes each result as a review. `stage`: opened from the day's plan, in its language, until
 * the learner picks another; their own choice stays as it was.
 */
export function useSnakeGame(stage: DayStage | null = null) {
  let ofPlan = stage?.lang;
  const game = shallowRef<SnakeSession | null>(null);
  const phase = ref<"loading" | "failed" | "empty" | "ready">("loading");
  // The board just played stays on screen for a moment while the engine is already on the next word.
  const frozen = shallowRef<BoardView | null>(null);
  const status = ref<SnakeStatus>({ kind: "intro" });
  const audio = ref<AudioAccess>("off");
  const language = ref<string>();
  const history = shallowRef<HistoryWord[]>([]);
  let seen: number[] = [];
  let seenStarters: string[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Words missed in another game, until they are dealt. */
  let missed: MissedWords | null = null;
  /** The last wrong try at the word being played. */
  let wrongTry: string | undefined;
  const voice = useGameVoice(() => audio.value);
  const spoken = ({ entryId, starterId }: SnakeItem, lang: string) => ({ entryId, starterId, lang });
  let voiceAwake = false;
  const words = useGameWords(
    "snake",
    (starterId, lang, entryId) => {
      const saved = (item: SnakeItem) => (item.starterId === starterId ? { ...item, entryId } : item);
      history.value = history.value.map((word) =>
        word.language === lang ? { ...word, item: saved(word.item) } : word,
      );
      const current = game.value;
      if (!current) return;
      game.value = {
        ...current,
        items: current.items.map((item) => (snakeItemLang(current, item) === lang ? saved(item) : item)),
      };
    },
    remember,
  );
  const { removed, removeWord, restoreWord, saveState, savingWord } = words;

  const view = computed<BoardView | null>(() => {
    const current = game.value;
    // The item is read from the game: saving the word on screen gives it a dictionary entry.
    if (frozen.value) return { ...frozen.value, item: current?.items[frozen.value.index] ?? frozen.value.item };
    const item = current?.items[current.index];
    if (!current?.board || !item) return null;
    return { item, index: current.index, board: current.board, chain: current.chain, hint: current.hint, tone: "play" };
  });
  /** Words of other languages stay kept, but out of a game played in one. */
  const shownHistory = computed(() => {
    const playing = game.value?.languageCode;
    return !playing || playing === ALL_LANGUAGES
      ? history.value
      : history.value.filter((word) => word.language === playing);
  });
  const finished = computed(() => phase.value === "ready" && view.value === null);
  const summary = computed(() => (game.value ? snakeSummary(game.value) : null));

  // Every word brings a new board. The next one is fetched while the finished one is still on show.
  watch([() => game.value?.board, audio, gameVoiceOn], () => {
    const current = game.value;
    const item = current?.items[current.index];
    if (current && item) voice.prepare(spoken(item, snakeItemLang(current, item)));
  });

  /** For the first touch or key press with the sound on. Once is enough, and once more would cut the word being said. */
  function wakeVoice(): void {
    if (voiceAwake || !gameVoiceOn.value || audio.value !== "ok") return;
    voiceAwake = true;
    voice.unlock();
  }

  function remember(): void {
    if (!game.value) return;
    saveSnake({
      day: today(),
      game: game.value,
      seen,
      seenStarters,
      language: language.value,
      audio: audio.value,
      removed: removed.value,
      history: history.value,
    });
  }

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

  function record(event: Extract<SnakeEvent, { type: "solved" | "skipped" }>, misses: number): void {
    const { entryId, starterId } = event.item;
    const result = event.type === "solved" ? event.result : "skipped";
    const word = { item: event.item, language: game.value ? snakeItemLang(game.value, event.item) : "", result };
    void voice.say(spoken(event.item, word.language));
    history.value = [word, ...history.value.filter((other) => !sameWord(word, other))].slice(0, MAX_HISTORY);
    if (starterId) seenStarters = [...seenStarters.filter((id) => id !== starterId), starterId].slice(-MAX_SEEN);
    practiceAnswer(
      { entryId, starterId, lang: word.language },
      { game: "snake", result, practice: event.practice, misses, ...(wrongTry ? { given: wrongTry } : {}) },
    );
    wrongTry = undefined;
    if (entryId === null) return;
    seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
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
        remember();
      } else if (moved || hint !== current.hint) {
        if (moved) haptic("tick");
        // The hint or the miss it answered is behind the learner now.
        status.value = { kind: "intro" };
      }
      return;
    }
    if (current.results.length === 0 && current.misses === 0) practiceStep("snake", "started");
    if (played.events.some(({ type }) => type === "finished")) practiceStep("snake", "finished");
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
      record(event, current.misses);
    } else if (event.type === "skipped") {
      status.value = { kind: "answer", answer: event.item.answer };
      hold({ ...before, chain: event.path, hint: null, tone: "answer" }, ANSWER_MS);
      record(event, current.misses);
    }
    remember();
  }

  const saveWord = (item: SnakeItem, code: string) => words.saveWords([{ ...item, lang: code }]);

  async function playIn(code: string): Promise<void> {
    language.value = code;
    ofPlan = undefined;
    await deal();
  }

  async function deal(): Promise<void> {
    phase.value = "loading";
    release();
    wrongTry = undefined;
    // Sent first: the server picks the next words by the schedule these results change.
    await flushOutbox();
    try {
      const again = missed && { again: missed.again, againStarters: missed.againStarters };
      const dealt = await learnApi.snakeGame({
        seen,
        seenStarters,
        ...again,
        language: ofPlan ?? language.value,
        ...(stage?.task === "review" ? { learnt: true } : {}),
      });
      missed = null;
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
    missed = takeMissed("snake");
    if (saved) {
      if (saved.unsent?.length) {
        adoptUnsent("snake", saved.unsent);
        saveSnake({ ...saved, unsent: [] });
      }
      language.value = saved.language;
      removed.value = saved.removed ?? [];
      audio.value = saved.audio ?? "off";
      history.value = historyOf(saved);
      if (saved.day === today()) {
        seen = saved.seen;
        seenStarters = saved.seenStarters ?? [];
        if (!missed && saved.game.board && stillFits(saved.game) && (!ofPlan || saved.game.languageCode === ofPlan)) {
          game.value = saved.game;
          phase.value = "ready";
          void flushOutbox();
          return;
        }
      }
    }
    if (missed) language.value = missed.language;
    await deal();
  }

  onScopeDispose(() => clearTimeout(timer));

  return {
    act,
    audio,
    deal,
    finished,
    game,
    history: shownHistory,
    language,
    next: release,
    open,
    pause,
    phase,
    playIn,
    removeWord,
    restoreWord,
    saveFailed: answersStuck,
    saveState,
    saveWord,
    savingWord,
    send: flushOutbox,
    status,
    summary,
    view,
    wakeVoice,
  };
}
