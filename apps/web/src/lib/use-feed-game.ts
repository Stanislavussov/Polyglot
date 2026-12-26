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
import { useGameVoice } from "./game-voice";
import { haptic } from "./haptics";
import { learnApi } from "./learn-api";
import { takeMissed } from "./missed-words";
import { answersStuck, flushOutbox } from "./outbox";
import { currentState } from "./paid-features";
import type { DayStage } from "./path-stage";
import { adoptUnsent, practiceAnswer, practiceStep } from "./practice-log";
import { settings } from "./settings-store";
import { today } from "./snake-store";
import type { AudioAccess } from "./types";
import { useGameWords } from "./use-game-words";
import { gameVoiceOn } from "./word-game-settings";

/** Long enough to see the monster eat; a miss waits for the learner instead. */
const FED_MS = 950;
/** By ear this is the only time the word is seen with its meaning. */
const FED_BY_EAR_MS = 1800;
/** A word that takes longer to load is shown in writing: a slow network must not stop the game. */
const SLOW_MS = 5000;
/** The server takes at most this many. */
const MAX_SEEN = 200;

export type FeedTone = "play" | FeedResult;

/** Asked by ear, a word is first on its way, then it sounds, then it was said. */
export type FeedSpeech = "coming" | "speaking" | "said";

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
 * `stage`: opened from the day's plan, in its language, until the learner picks another; their own choice stays as it was.
 */
export function useFeedGame(stage: DayStage | null = null) {
  const saved = loadFeed();
  const missedElsewhere = takeMissed("feed");
  const phase = ref<"loading" | "failed" | "empty" | "intro" | "playing" | "done">("loading");
  const game = shallowRef<FeedSession | null>(null);
  // The word just played stays on screen for a moment while the engine is already on the next one.
  const frozen = shallowRef<FeedView | null>(null);
  const audio = ref<AudioAccess>("off");
  const fresh = shallowRef<FeedItem[]>(saved.fresh);
  const level = ref(saved.level);
  const stars = ref(saved.stars);
  const calm = ref(saved.calm);
  const threeLives = ref(saved.threeLives);
  const paused = ref(false);
  const picked = ref(missedElsewhere?.language ?? saved.language);
  const ofPlan = ref(stage?.lang);
  const pickedEar = ref(saved.byEar);
  const byEar = computed(() => pickedEar.value && currentState("pronunciation", audio.value) === "ok");
  // A language dropped in Settings since then falls back to the main one.
  const language = computed(() => {
    const studied = settings.value?.learningLangs ?? [];
    if (ofPlan.value && studied.includes(ofPlan.value)) return ofPlan.value;
    const known = picked.value === ALL_LANGUAGES ? studied.length > 1 : studied.includes(picked.value);
    return known ? picked.value : (studied[0] ?? "");
  });
  /** What the dealt game was asked for: another choice before the start needs another deal. */
  let dealtFor = "";
  const sameDay = saved.day === today();
  let seen = sameDay ? saved.seen : [];
  let seenStarters = sameDay ? saved.seenStarters : [];
  // The last missed are asked for first, so the words of the other game are all dealt however many wait from earlier ones.
  let again = (missedElsewhere?.again ?? []).reduce<number[]>((list, id) => append(list, id), saved.again);
  let againStarters = (missedElsewhere?.againStarters ?? []).reduce<string[]>(
    (list, id) => append(list, id),
    saved.againStarters,
  );
  /** Own words this game has already graded: missed again on its return, a word must not fall twice. */
  let graded = new Set<number>();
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
      byEar: pickedEar.value,
      calm: calm.value,
      threeLives: threeLives.value,
      language: picked.value,
    });
  }
  watch([calm, threeLives, picked, pickedEar], remember);

  if (saved.unsent?.length) adoptUnsent("feed", saved.unsent);
  if (saved.unsent?.length || missedElsewhere) remember();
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
  const voice = useGameVoice(() => audio.value);
  const prepareWord = () => {
    if (view.value?.tone === "play") voice.prepare(view.value.item);
  };
  watch([view, gameVoiceOn], prepareWord);

  const speech = ref<FeedSpeech>("said");
  /** The asked word is shown, because it could not be heard. */
  const written = ref(false);
  let telling = 0;
  const hush = () => {
    telling += 1;
    speech.value = "said";
  };
  async function tell(): Promise<void> {
    hush();
    const current = view.value;
    if (!current?.item.byEar || current.tone !== "play" || paused.value) return;
    if (!gameVoiceOn.value) {
      written.value = true;
      return;
    }
    const mine = telling;
    const inWriting = () => {
      if (telling !== mine) return;
      written.value = true;
      speech.value = "said";
    };
    speech.value = "coming";
    const slow = setTimeout(inWriting, SLOW_MS);
    const heard = await voice.hear(current.item, () => {
      clearTimeout(slow);
      if (telling === mine) speech.value = "speaking";
    });
    clearTimeout(slow);
    if (!heard) inWriting();
    else if (telling === mine) speech.value = "said";
  }
  const askedIndex = computed(() => (view.value?.tone === "play" ? view.value.index : null));
  watch(askedIndex, (index) => {
    if (index === null) return hush();
    written.value = false;
    void tell();
    const next = game.value?.items[index + 1];
    if (next?.byEar) voice.prepare(next);
  });
  watch(gameVoiceOn, tell);
  watch(paused, (now) => {
    if (now && view.value?.item.byEar) voice.stop();
    void tell();
  });
  function repeat(): void {
    const current = view.value;
    if (!current) return;
    const wasOff = !gameVoiceOn.value;
    gameVoiceOn.value = true;
    if (current.tone !== "play") void voice.say(current.item);
    else if (!wasOff) void tell();
  }

  const seconds = computed(() => (game.value ? feedFallSeconds(game.value) : 0));
  /** The words of this game that were played, with how it went the first time. */
  const played = computed(() =>
    (game.value?.results ?? []).flatMap((result, index) => {
      const item = game.value?.items[index];
      return item && !item.returned ? [{ item, result }] : [];
    }),
  );
  const unsaved = computed(() => fresh.value.filter((item) => item.entryId === null));

  function record(item: FeedItem, result: FeedResult, choice: number | null): void {
    const { entryId, starterId } = item;
    // Picking one of three is weak evidence of knowing, and running out of time of forgetting: only a word due now is
    // graded for either. Every answer is kept.
    const weak = !item.due && (result === "fed" || choice === null);
    const practice = entryId !== null && (weak || graded.has(entryId));
    if (entryId !== null && !practice) graded.add(entryId);
    practiceAnswer(item, {
      game: "feed",
      result,
      practice,
      ...(result === "missed" && choice !== null
        ? { given: item.options[choice]?.[item.byEar ? "meaning" : "text"] }
        : {}),
    });
    // Fed only on its return, a minute after the answer was shown, a word still opens the next game.
    const missed = result === "missed" || item.returned === true;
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
    // A guess before the word was heard says nothing about knowing it.
    if (speech.value === "coming" && !written.value) return;
    const next = playFeed(game.value, choice);
    if (!next.event) return;
    game.value = next.session;
    frozen.value = { ...before, tone: next.event.type, choice };
    const { item } = next.event;
    // Heard a moment ago, a right answer to it needs no repeat; after a miss it is heard next to its spelling.
    if (!item.byEar || next.event.type === "missed") void voice.say(item);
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
    if (next.event.type === "fed") timer = setTimeout(goOn, item.byEar ? FED_BY_EAR_MS : FED_MS);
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
        ...(stage?.task === "learn" ? { unlearnt: true } : {}),
        ...(stage?.task === "review" ? { learnt: true } : {}),
        byEar: pickedEar.value,
      });
      game.value = dealt.game && createFeedSession(dealt.game.items, level.value, threeLives.value);
      graded = new Set();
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
    voice.unlock();
    const dealtByEar = game.value?.items.some((item) => item.byEar) ?? false;
    if (language.value !== dealtFor || byEar.value !== dealtByEar) return deal("playing");
    fresh.value = [];
    // Dealt before the learner chose how to play.
    if (game.value) game.value = { ...game.value, threeLives: threeLives.value };
    phase.value = "playing";
    practiceStep("feed", "started");
    remember();
  }

  onScopeDispose(() => clearTimeout(timer));

  return {
    again: () => {
      voice.unlock();
      return deal("playing");
    },
    audio,
    byEar,
    calm,
    fresh,
    game,
    goOn,
    language,
    level,
    open: () => {
      voice.stop();
      return deal("intro");
    },
    paused,
    phase,
    pickLanguage: (code: string) => {
      picked.value = code;
      ofPlan.value = undefined;
    },
    pickWay: (ear: boolean) => {
      pickedEar.value = ear;
      // Picked after the sound was turned off in some other game, it would be a silent one.
      if (ear) gameVoiceOn.value = true;
    },
    play,
    played,
    removeWord,
    repeat,
    restoreWord,
    saveFailed: answersStuck,
    saveState,
    saveWords,
    savingWord,
    seconds,
    send: flushOutbox,
    speech,
    stars,
    start,
    threeLives,
    unsaved,
    view,
    written,
  };
}
