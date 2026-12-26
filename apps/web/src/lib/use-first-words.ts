import {
  type FeedItem,
  type FeedSession,
  feedEaten,
  feedFallSeconds,
  feedFinished,
  playFeed,
} from "@polyglot/core/word-feed";
import { type SnakeSession, snakeItemLang } from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { api } from "./api";
import { feedWordKey } from "./feed-store";
import { useGameVoice } from "./game-voice";
import { haptic } from "./haptics";
import type { SaveState } from "./save-button";
import type { AudioAccess, FirstWords } from "./types";
import type { FeedView } from "./use-feed-game";
import { useGameWords } from "./use-game-words";
import { type BoardView, useSnakeBoard } from "./use-snake-board";
import { gameVoiceOn } from "./word-game-settings";

const FED_MS = 950;

/**
 * The two short games of onboarding over the same few words: first recognised, then spelled. The rules are the engines'
 * own. Nothing is sent to the learner's review: a word seen a minute ago says nothing about knowing it. Every word met
 * goes to the dictionary by itself, shown as kept at once.
 */
export function useFirstWords() {
  const feed = shallowRef<FeedSession | null>(null);
  const snake = shallowRef<SnakeSession | null>(null);
  const audio = ref<AudioAccess>("off");
  const frozen = shallowRef<FeedView | null>(null);
  const met = shallowRef<FeedItem[]>([]);
  /** The word the server did not take: it offers to be saved again. */
  const refused = ref<string[]>([]);
  const failed = ref<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<unknown> = Promise.resolve();
  let voiceAwake = false;

  const voice = useGameVoice(() => audio.value);
  const words = useGameWords(
    null,
    (starterId, lang, entryId) => {
      met.value = met.value.map((item) =>
        item.starterId === starterId && item.lang === lang ? { ...item, entryId } : item,
      );
    },
    () => undefined,
    api.saveFirstWord,
  );

  const playing = computed<FeedView | null>(() => {
    if (frozen.value) return frozen.value;
    const current = feed.value;
    const item = current?.items[current.index];
    if (!current || !item || feedFinished(current)) return null;
    return { item, index: current.index, tone: "play", choice: null };
  });
  // The last picture stays while its step slides away, instead of an empty card.
  const feedView = computed<FeedView | null>((last) => playing.value ?? last ?? null);
  const feedOver = computed(() => feed.value !== null && playing.value === null);

  const board = useSnakeBoard(snake, {
    answered: ({ item }) => {
      const current = snake.value;
      if (current) void voice.say({ ...item, lang: snakeItemLang(current, item) });
    },
  });
  const snakeView = computed<BoardView | null>((last) => board.view.value ?? last ?? null);
  const snakeOver = computed(() => snake.value !== null && board.view.value === null);

  watch([playing, gameVoiceOn], () => {
    if (playing.value) voice.prepare(playing.value.item);
  });

  function deal(dealt: FirstWords, access: AudioAccess): void {
    clearTimeout(timer);
    frozen.value = null;
    board.clear();
    audio.value = access;
    feed.value = dealt.feed;
    snake.value = dealt.snake;
  }

  /** For the first touch with the sound on: iOS lets later words sound only from an element started by a finger. */
  function wakeVoice(): void {
    if (voiceAwake || !gameVoiceOn.value || audio.value !== "ok") return;
    voiceAwake = true;
    voice.unlock();
  }

  function keep(item: FeedItem): void {
    const key = feedWordKey(item);
    refused.value = refused.value.filter((known) => known !== key);
    if (failed.value === key) failed.value = null;
    saving = words.saveWords([item]).then((kept) => {
      if (!kept) refused.value = [...refused.value, key];
    });
  }

  /** `choice` is the option given to the monster, or null when the right one hit the ground. */
  function play(choice: number | null): void {
    const before = playing.value;
    if (!feed.value || before?.tone !== "play") return;
    const { event, session } = playFeed(feed.value, choice);
    if (!event) return;
    feed.value = session;
    frozen.value = { ...before, tone: event.type, choice };
    void voice.say(event.item);
    haptic(event.type === "fed" ? "success" : "error");
    if (!event.item.returned) {
      met.value = [...met.value.filter((item) => feedWordKey(item) !== feedWordKey(event.item)), event.item];
      keep(event.item);
    }
    if (event.type === "fed") timer = setTimeout(goOn, FED_MS);
  }

  function goOn(): void {
    clearTimeout(timer);
    frozen.value = null;
  }

  function stateOf(item: FeedItem): SaveState {
    if (item.entryId !== null) return words.saveState(item);
    return refused.value.includes(feedWordKey(item)) ? "unsaved" : "saved";
  }

  async function changeWord(item: FeedItem, change: "save" | "remove" | "restore"): Promise<void> {
    if (change === "save") return keep(item);
    const key = feedWordKey(item);
    // Pressed while the word is still on its way: only then does it get the entry to take out.
    await saving;
    const now = met.value.find((known) => feedWordKey(known) === key) ?? item;
    const done = await (change === "remove" ? words.removeWord(now) : words.restoreWord(now));
    failed.value = done ? null : key;
  }

  onScopeDispose(() => clearTimeout(timer));

  return {
    act: board.act,
    audio,
    changeWord,
    deal,
    /** From 0, hungry, to 1, full. */
    fullness: computed(() => (feed.value ? feedEaten(feed.value) / feed.value.goal : 0)),
    failed: computed(() => failed.value ?? refused.value[0] ?? null),
    feedOver,
    feedView,
    goOn,
    met,
    pending: words.savingWord,
    play,
    seconds: computed(() => (feed.value ? feedFallSeconds(feed.value) : 0)),
    snake,
    snakeOver,
    snakeView,
    stateOf,
    status: board.status,
    streak: computed(() => feed.value?.streak ?? 0),
    wakeVoice,
  };
}
