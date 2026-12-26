import {
  createFeedSession,
  type FeedItem,
  type FeedResult,
  type FeedSession,
  feedFallSeconds,
  feedFinished,
  feedStars,
  playFeed,
} from "@polyglot/core/word-feed";
import { ALL_LANGUAGES } from "@polyglot/core/word-snake";
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { loadFeed, saveFeed } from "./feed-store";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import { answersStuck, flushOutbox } from "./outbox";
import type { PathStage } from "./path-stage";
import { adoptUnsent, practiceAnswer, practiceStep } from "./practice-log";
import { settings } from "./settings-store";
import { today } from "./snake-store";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";

/** Long enough to see the monster eat; a miss waits for the learner instead. */
const FED_MS = 950;
/** The server takes at most this many. */
const MAX_SEEN = 200;

export type FeedTone = "play" | FeedResult;

export interface FeedView {
  item: FeedItem;
  index: number;
  tone: FeedTone;
  /** The option given to the monster; null while playing and when the right one hit the ground. */
  choice: number | null;
}

const sameWord = (a: FeedItem, b: FeedItem) => a.starterId === b.starterId && a.lang === b.lang;
const append = <T>(list: readonly T[], value: T) =>
  [...list.filter((known) => known !== value), value].slice(-MAX_SEEN);

/**
 * One visit to "Feed the monster": the rules run here through the core engine, the server deals and takes results.
 * `stage`: opened from the plan of the day, in its language and with the words it asks to learn first.
 */
export function useFeedGame(stage: PathStage | null = null) {
  const saved = loadFeed();
  const phase = ref<"loading" | "failed" | "empty" | "intro" | "playing" | "done">("loading");
  const game = shallowRef<FeedSession | null>(null);
  // The word just played stays on screen for a moment while the engine is already on the next one.
  const frozen = shallowRef<FeedView | null>(null);
  const audio = ref<AudioAccess>("off");
  const fresh = shallowRef<FeedItem[]>(saved.fresh);
  const level = ref(saved.level);
  const stars = ref(saved.stars);
  const calm = ref(saved.calm);
  const paused = ref(false);
  const picked = ref(stage?.lang ?? saved.language);
  // A language dropped in Settings since then falls back to the main one.
  const language = computed(() => {
    const studied = settings.value?.learningLangs ?? [];
    const known = picked.value === ALL_LANGUAGES ? studied.length > 1 : studied.includes(picked.value);
    return known ? picked.value : (studied[0] ?? "");
  });
  /** What the dealt game was asked for: another choice before the start needs another deal. */
  let dealtFor = "";
  const sameDay = saved.day === today();
  let seen = sameDay ? saved.seen : [];
  let seenStarters = sameDay ? saved.seenStarters : [];
  let again = saved.again;
  let againStarters = saved.againStarters;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function remember(): void {
    saveFeed({
      day: today(),
      seen,
      seenStarters,
      again,
      againStarters,
      fresh: fresh.value.filter((item) => item.entryId === null),
      level: level.value,
      stars: stars.value,
      calm: calm.value,
      language: picked.value,
    });
  }
  watch([calm, picked], remember);

  if (saved.unsent?.length) {
    adoptUnsent("feed", saved.unsent);
    remember();
  }
  const { removeWord, restoreWord, saveState, saveWords, savingWord } = useGameWords(
    "feed",
    (starterId, lang, entryId) => {
      const withEntry = (item: FeedItem) =>
        item.starterId === starterId && item.lang === lang ? { ...item, entryId } : item;
      fresh.value = fresh.value.map(withEntry);
      if (game.value) game.value = { ...game.value, items: game.value.items.map(withEntry) };
    },
    remember,
  );

  const view = computed<FeedView | null>(() => {
    if (phase.value !== "playing") return null;
    if (frozen.value) return frozen.value;
    const current = game.value;
    const item = current?.items[current.index];
    return current && item ? { item, index: current.index, tone: "play", choice: null } : null;
  });
  const seconds = computed(() => (game.value ? feedFallSeconds(game.value) : 0));
  /** The words of this game that were played, with how it went. */
  const played = computed(() =>
    (game.value?.results ?? []).flatMap((result, index) => {
      const item = game.value?.items[index];
      return item ? [{ item, result }] : [];
    }),
  );
  const unsaved = computed(() => fresh.value.filter((item) => item.entryId === null));

  function record(item: FeedItem, result: FeedResult, choice: number | null): void {
    // Picking one of three is weak evidence: a right answer grades only a word due now, but every answer is kept.
    practiceAnswer(item, {
      game: "feed",
      result,
      practice: result === "fed" && !item.due,
      ...(result === "missed" && choice !== null ? { given: item.options[choice]?.text } : {}),
    });
    const { entryId, starterId } = item;
    const missed = result === "missed";
    if (starterId) {
      seenStarters = append(seenStarters, starterId);
      againStarters = missed ? append(againStarters, starterId) : againStarters.filter((id) => id !== starterId);
      fresh.value = [...fresh.value.filter((known) => !sameWord(known, item)), item];
    }
    if (entryId === null) return;
    seen = append(seen, entryId);
    again = missed ? append(again, entryId) : again.filter((id) => id !== entryId);
  }

  /** `choice` is the option given to the monster, or null when the right one hit the ground. */
  function play(choice: number | null): void {
    const before = view.value;
    if (!game.value || before?.tone !== "play" || paused.value) return;
    const next = playFeed(game.value, choice);
    if (!next.event) return;
    game.value = next.session;
    frozen.value = { ...before, tone: next.event.type, choice };
    haptic(next.event.type === "fed" ? "success" : "error");
    // Kept at once: closing the app on the last bite must not take the level back.
    const earned = feedStars(next.session);
    if (earned > 0) {
      level.value = next.session.level + 1;
      stars.value += earned;
    }
    record(next.event.item, next.event.type, choice);
    if (feedFinished(next.session)) practiceStep("feed", "finished");
    remember();
    if (next.event.type === "fed") timer = setTimeout(goOn, FED_MS);
  }

  function goOn(): void {
    clearTimeout(timer);
    frozen.value = null;
    if (game.value && feedFinished(game.value)) phase.value = "done";
  }

  async function deal(then: "intro" | "playing"): Promise<void> {
    phase.value = "loading";
    paused.value = false;
    clearTimeout(timer);
    frozen.value = null;
    // Sent first: the server picks the next words by the schedule these results change.
    await flushOutbox();
    try {
      dealtFor = language.value;
      const dealt = await learnApi.feedGame({
        seen,
        seenStarters,
        again,
        againStarters,
        ...(dealtFor ? { language: dealtFor } : {}),
        ...(stage?.task === "learn" && dealtFor === stage.lang ? { learn: true } : {}),
      });
      game.value = dealt.game && createFeedSession(dealt.game.items, level.value);
      audio.value = dealt.audio;
      phase.value = dealt.game ? then : "empty";
      if (phase.value === "playing") practiceStep("feed", "started");
      if (dealt.game && then === "playing") fresh.value = [];
    } catch {
      phase.value = "failed";
    }
  }

  /** The words offered from the last game make way for the ones met in this one. */
  async function start(): Promise<void> {
    if (language.value !== dealtFor) return deal("playing");
    fresh.value = [];
    phase.value = "playing";
    practiceStep("feed", "started");
    remember();
  }

  onScopeDispose(() => clearTimeout(timer));

  return {
    again: () => deal("playing"),
    audio,
    calm,
    fresh,
    game,
    goOn,
    language,
    level,
    open: () => deal("intro"),
    paused,
    phase,
    pickLanguage: (code: string) => {
      picked.value = code;
    },
    play,
    played,
    removeWord,
    restoreWord,
    saveFailed: answersStuck,
    saveState,
    saveWords,
    savingWord,
    seconds,
    send: flushOutbox,
    stars,
    start,
    unsaved,
    view,
  };
}
