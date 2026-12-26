import {
  ALL_LANGUAGES,
  type SnakeItem,
  type SnakeSession,
  snakeItemLang,
  snakeSummary,
} from "@polyglot/core/word-snake";
import { computed, ref, shallowRef, watch } from "vue";
import { useGameVoice } from "./game-voice";
import { learnApi } from "./learn-api";
import { type MissedWords, takeMissed } from "./missed-words";
import { answersStuck, flushOutbox } from "./outbox";
import type { DayStage } from "./path-stage";
import { adoptUnsent, practiceAnswer, practiceStep } from "./practice-log";
import { settings } from "./settings-store";
import { type HistoryWord, historyOf, loadSnake, saveSnake, today } from "./snake-store";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";
import { type PlayedEvent, useSnakeBoard } from "./use-snake-board";
import { gameVoiceOn } from "./word-game-settings";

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

/**
 * One visit to the word game. The rules run here, in the browser, through the core engine; the
 * server deals the words and takes each result as a review. `stage`: opened from the day's plan, in its language, until
 * the learner picks another; their own choice stays as it was.
 */
export function useSnakeGame(stage: DayStage | null = null) {
  let ofPlan = stage?.lang;
  const game = shallowRef<SnakeSession | null>(null);
  const phase = ref<"loading" | "failed" | "empty" | "ready">("loading");
  const audio = ref<AudioAccess>("off");
  const language = ref<string>();
  const history = shallowRef<HistoryWord[]>([]);
  let seen: number[] = [];
  let seenStarters: string[] = [];
  /** Words missed in another game, until they are dealt. */
  let missed: MissedWords | null = null;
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

  const board = useSnakeBoard(game, {
    started: () => practiceStep("snake", "started"),
    answered: record,
    finished: () => practiceStep("snake", "finished"),
    changed: remember,
  });
  const { act, pause, release, status, view } = board;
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

  function record(event: PlayedEvent, misses: number, wrongTry: string | undefined): void {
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
    if (entryId === null) return;
    seen = [...seen.filter((id) => id !== entryId), entryId].slice(-MAX_SEEN);
  }

  const saveWord = (item: SnakeItem, code: string) => words.saveWords([{ ...item, lang: code }]);

  async function playIn(code: string): Promise<void> {
    language.value = code;
    ofPlan = undefined;
    await deal();
  }

  async function deal(): Promise<void> {
    phase.value = "loading";
    board.clear();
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
