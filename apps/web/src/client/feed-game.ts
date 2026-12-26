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
import type { DayStage } from "../lib/path-stage";
import type { AudioAccess } from "../lib/types";
import type { Access } from "./access";
import { FEED_KEY, loadFeed, type SavedFeed } from "./feed-store";
import { createGameVoice, type GameVoicePorts } from "./game-voice";
import { createGameWords, type GameWords, type GameWordsPorts } from "./game-words";
import { dayKey, keep } from "./kept";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import { takeMissed } from "./missed-words";
import type { Outbox } from "./outbox";
import type { Clock, DeviceStorage, Haptics, Presence } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

/** Long enough to see the monster eat; a miss waits for the learner instead. */
const FED_MS = 950;
/** By ear this is the only time the word is seen with its meaning. */
const FED_BY_EAR_MS = 1800;
/** A word that takes longer to load is shown in writing: a slow network must not stop the game. */
const SLOW_MS = 5000;
/** "Next" comes up under the finger that has just fed the wrong sweet; the same press must not skip the answer. */
const MISS_GUARD_MS = 350;
/** The server takes at most this many. */
const MAX_SEEN = 200;

export interface FeedView {
  item: FeedItem;
  index: number;
  tone: "play" | FeedResult;
  /** The option given to the monster; null while playing and when the right one hit the ground. */
  choice: number | null;
}

const sameWord = (a: FeedItem, b: FeedItem) => a.starterId === b.starterId && a.lang === b.lang;
const append = <T>(list: readonly T[], value: T) =>
  [...list.filter((known) => known !== value), value].slice(-MAX_SEEN);

export interface FeedState {
  phase: "loading" | "failed" | "empty" | "intro" | "playing" | "done";
  game: FeedSession | null;
  /** The word just played stays on screen for a moment while the engine is already on the next one. */
  frozen: FeedView | null;
  audio: AudioAccess;
  /** Ready-made words of the last game. */
  fresh: readonly FeedItem[];
  /** The level to play next. */
  level: number;
  /** Of all passed levels together. */
  stars: number;
  calm: boolean;
  threeLives: boolean;
  /** The language picked before a game, or "all"; empty until the learner picks one. */
  picked: string;
  /** Asked to hear the words, not read them. */
  pickedEar: boolean;
  /** Opened from the day's plan, until the learner picks another language. */
  ofPlan: string | undefined;
  paused: boolean;
  /** Asked by ear, a word is first on its way, then it sounds, then it was said. */
  speech: "coming" | "speaking" | "said";
  /** The asked word is shown, because it could not be heard. */
  written: boolean;
  /** How "Save all" went. */
  savedAll: "done" | "failed" | null;
}

export interface PlayedFeedWord {
  item: FeedItem;
  /** How it went the first time. */
  result: FeedResult;
}

interface FeedPorts extends GameVoicePorts, GameWordsPorts {
  api: GameVoicePorts["api"] & GameWordsPorts["api"];
  learnApi: Pick<LearnApi, "feedGame" | "snakeSaveStarter">;
  access: Pick<Access, "current">;
  clock: Clock;
  haptics: Haptics;
  language: Pick<Language, "t">;
  outbox: Pick<Outbox, "flush">;
  practice: Practice;
  presence: Pick<Presence, "follow">;
  settings: Pick<SettingsScreen, "get" | "languageName">;
  storage: DeviceStorage;
}

export interface FeedGame extends Store<FeedState> {
  words: GameWords;
  /** Also the way back from a game to the choices before it. */
  open: () => Promise<void>;
  start: () => Promise<void>;
  again: () => Promise<void>;
  pickLanguage: (language: string) => void;
  pickWay: (byEar: boolean) => void;
  setCalm: (calm: boolean) => void;
  setThreeLives: (threeLives: boolean) => void;
  /** `choice` is the option given to the monster, or null when the right one hit the ground. */
  play: (choice: number | null) => void;
  /** After a miss. False: the press was the one that made it. */
  next: () => boolean;
  pause: () => void;
  resume: () => void;
  /** Says the word once more, and turns the sound on for it. */
  repeat: () => void;
  saveAll: () => Promise<void>;
  view: () => FeedView | null;
  byEar: () => boolean;
  language: () => string;
  /** How long a sweet falls. */
  seconds: () => number;
  /** What the monster says it wants. */
  wants: () => string;
  /** By ear the word is seen once it was answered, or when it could not be heard. */
  shownWord: () => string;
  message: () => string;
  played: () => PlayedFeedWord[];
  /** Due words named right: these the game has moved on in the learner's own review. */
  reviewed: () => number;
  /** The choice on the last screen is for the next game, so the language is read from the words. */
  playedIn: () => string;
  /** Those another game can deal. */
  missed: () => FeedItem[];
  unsaved: () => FeedItem[];
  stop: () => void;
}

/**
 * One visit to "Feed the monster": the rules run here through the core engine, the server deals and takes results.
 * `stage`: opened from the day's plan, in its language, until the learner picks another; their own choice stays as it was.
 */
export function createFeedGame(ports: FeedPorts, stage: DayStage | null = null): FeedGame {
  const {
    access,
    clock,
    gameSwitches,
    haptics,
    language: texts,
    learnApi,
    outbox,
    practice,
    settings,
    storage,
  } = ports;
  const { t } = texts;
  const saved = loadFeed(storage);
  const missedElsewhere = takeMissed(storage, "feed");
  const { get, set, subscribe } = createStore<FeedState>({
    phase: "loading",
    game: null,
    frozen: null,
    audio: "off",
    fresh: saved.fresh,
    level: saved.level,
    stars: saved.stars,
    calm: saved.calm,
    threeLives: saved.threeLives,
    picked: missedElsewhere?.language ?? saved.language,
    pickedEar: saved.byEar,
    ofPlan: stage?.lang,
    paused: false,
    speech: "said",
    written: false,
    savedAll: null,
  });
  /** What the dealt game was asked for: another choice before the start needs another deal. */
  let dealtFor = "";
  const isSameDay = saved.day === dayKey();
  let seen = isSameDay ? saved.seen : [];
  let seenStarters = isSameDay ? saved.seenStarters : [];
  // The last missed are asked for first, so the words of the other game are all dealt however many wait from earlier ones.
  let again = (missedElsewhere?.again ?? []).reduce<number[]>((list, id) => append(list, id), saved.again);
  let againStarters = (missedElsewhere?.againStarters ?? []).reduce<string[]>(
    (list, id) => append(list, id),
    saved.againStarters,
  );
  /** Own words this game has already graded: missed again on its return, a word must not fall twice. */
  let graded = new Set<number>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let missedAt = 0;
  /** The word asked now; null between two. */
  let asked: number | null = null;
  let telling = 0;

  const voice = createGameVoice(
    ports,
    () => get().audio,
    () => {
      prepareVoice();
      void tell();
    },
  );
  const words = createGameWords(ports, {
    game: "feed",
    onSaved(starterId, lang, entryId) {
      const withEntry = (item: FeedItem) =>
        item.starterId === starterId && item.lang === lang ? { ...item, entryId } : item;
      const { fresh, game } = get();
      set({ fresh: fresh.map(withEntry), game: game && { ...game, items: game.items.map(withEntry) } });
    },
    remember,
  });
  if (saved.unsent?.length) practice.adopt("feed", saved.unsent);
  if (saved.unsent?.length || missedElsewhere) remember();
  // Nobody watches a game in a hidden tab.
  const leavePresence = ports.presence.follow((here) => {
    if (!here) pause();
  });

  function remember(): void {
    const { calm, level, picked, pickedEar, stars, threeLives } = get();
    keep(storage, FEED_KEY, {
      day: dayKey(),
      seen,
      seenStarters,
      again,
      againStarters,
      fresh: unsaved(),
      level,
      stars,
      byEar: pickedEar,
      calm,
      threeLives,
      language: picked,
    } satisfies SavedFeed);
  }
  function choose(choice: Partial<FeedState>): void {
    set(choice);
    remember();
  }

  const byEar = () => get().pickedEar && access.current("pronunciation", get().audio) === "ok";
  function language(): string {
    const { ofPlan, picked } = get();
    const studied = settings.get().settings?.learningLangs ?? [];
    if (ofPlan && studied.includes(ofPlan)) return ofPlan;
    // A language dropped in Settings since then falls back to the main one.
    const isKnown = picked === ALL_LANGUAGES ? studied.length > 1 : studied.includes(picked);
    return isKnown ? picked : (studied[0] ?? "");
  }
  function unsaved(): FeedItem[] {
    return get().fresh.filter((item) => item.entryId === null);
  }

  function view(): FeedView | null {
    const { frozen, game, phase } = get();
    if (phase !== "playing") return null;
    if (frozen) return frozen;
    const item = game?.items[game.index];
    return game && item ? { item, index: game.index, tone: "play", choice: null } : null;
  }

  function prepareVoice(): void {
    const shown = view();
    if (shown?.tone === "play") voice.prepare(shown.item);
  }

  /** To be called when the word on show may have changed: the new one is asked for aloud. */
  function follow(): void {
    prepareVoice();
    const shown = view();
    const now = shown?.tone === "play" ? shown.index : null;
    if (now === asked) return;
    asked = now;
    if (now === null) {
      hush();
      return;
    }
    set({ written: false });
    void tell();
    const next = get().game?.items[now + 1];
    if (next?.byEar) voice.prepare(next);
  }

  function hush(): void {
    telling += 1;
    set({ speech: "said" });
  }

  async function tell(): Promise<void> {
    hush();
    const current = view();
    if (!current?.item.byEar || current.tone !== "play" || get().paused) return;
    if (!gameSwitches.get().voice) {
      set({ written: true });
      return;
    }
    const mine = telling;
    const inWriting = () => {
      if (telling === mine) set({ written: true, speech: "said" });
    };
    set({ speech: "coming" });
    const slow = setTimeout(inWriting, SLOW_MS);
    const isHeard = await voice.hear(current.item, () => {
      clearTimeout(slow);
      if (telling === mine) set({ speech: "speaking" });
    });
    clearTimeout(slow);
    if (!isHeard) inWriting();
    else if (telling === mine) set({ speech: "said" });
  }

  function record(item: FeedItem, result: FeedResult, choice: number | null): void {
    const { entryId, starterId } = item;
    // Picking one of three is weak evidence of knowing, and running out of time of forgetting: only a word due now is
    // graded for either. Every answer is kept.
    const isWeak = !item.due && (result === "fed" || choice === null);
    const isPractice = entryId !== null && (isWeak || graded.has(entryId));
    if (entryId !== null && !isPractice) graded.add(entryId);
    practice.answer(item, {
      game: "feed",
      result,
      practice: isPractice,
      ...(result === "missed" && choice !== null
        ? { given: item.options[choice]?.[item.byEar ? "meaning" : "text"] }
        : {}),
    });
    // Fed only on its return, a minute after the answer was shown, a word still opens the next game.
    const isMissed = result === "missed" || item.returned === true;
    if (starterId) {
      seenStarters = append(seenStarters, starterId);
      againStarters = isMissed ? append(againStarters, starterId) : againStarters.filter((id) => id !== starterId);
      set({ fresh: [...get().fresh.filter((known) => !sameWord(known, item)), item] });
    }
    if (entryId === null) return;
    seen = append(seen, entryId);
    again = isMissed ? append(again, entryId) : again.filter((id) => id !== entryId);
  }

  function play(choice: number | null): void {
    const { game, paused, speech, written } = get();
    const before = view();
    if (!game || before?.tone !== "play" || paused) return;
    // A guess before the word was heard says nothing about knowing it.
    if (speech === "coming" && !written) return;
    const { event, session } = playFeed(game, choice);
    if (!event) return;
    const { item, type } = event;
    if (type === "missed") missedAt = clock.now();
    set({ game: session, frozen: { ...before, tone: type, choice } });
    follow();
    // Heard a moment ago, a right answer to it needs no repeat; after a miss it is heard next to its spelling.
    if (!item.byEar || type === "missed") void voice.say(item);
    haptics.play(type === "fed" ? "success" : "error");
    // Kept at once: closing the app on the last bite must not take the level back.
    const earned = feedStars(session);
    if (earned > 0) set({ level: session.level + 1, stars: get().stars + earned });
    record(item, type, choice);
    if (feedFinished(session)) practice.step("feed", "finished");
    remember();
    if (type === "fed") timer = setTimeout(goOn, item.byEar ? FED_BY_EAR_MS : FED_MS);
  }

  function goOn(): void {
    clearTimeout(timer);
    const { game, phase } = get();
    set({ frozen: null, phase: game && feedFinished(game) ? "done" : phase });
    follow();
  }

  async function deal(then: "intro" | "playing"): Promise<void> {
    clearTimeout(timer);
    set({ phase: "loading", paused: false, frozen: null });
    follow();
    // Sent first: the server picks the next words by the schedule these results change.
    await outbox.flush();
    try {
      dealtFor = language();
      const { audio, game } = await learnApi.feedGame({
        seen,
        seenStarters,
        again,
        againStarters,
        ...(dealtFor ? { language: dealtFor } : {}),
        ...(stage?.task === "learn" ? { unlearnt: true } : {}),
        byEar: get().pickedEar,
      });
      graded = new Set();
      const { fresh, level, threeLives } = get();
      const isStarted = game !== null && then === "playing";
      set({
        game: game && createFeedSession(game.items, level, threeLives),
        audio,
        phase: game ? then : "empty",
        fresh: isStarted ? [] : fresh,
      });
      if (isStarted) practice.step("feed", "started");
      follow();
    } catch {
      set({ phase: "failed" });
    }
  }

  function pause(): void {
    if (get().paused || view()?.tone !== "play") return;
    set({ paused: true });
    if (view()?.item.byEar) voice.hush();
    hush();
  }

  const played = () =>
    (get().game?.results ?? []).flatMap((result, index) => {
      const item = get().game?.items[index];
      return item && !item.returned ? [{ item, result }] : [];
    });

  return {
    get,
    subscribe,
    words,
    open() {
      voice.hush();
      return deal("intro");
    },
    /** The words offered from the last game make way for the ones met in this one. */
    async start() {
      set({ savedAll: null });
      voice.unlock();
      const { game, threeLives } = get();
      const isDealtByEar = game?.items.some((item) => item.byEar) ?? false;
      if (language() !== dealtFor || byEar() !== isDealtByEar) return deal("playing");
      // Dealt before the learner chose how to play.
      set({ fresh: [], game: game && { ...game, threeLives }, phase: "playing" });
      practice.step("feed", "started");
      remember();
      follow();
    },
    again() {
      set({ savedAll: null });
      voice.unlock();
      return deal("playing");
    },
    pickLanguage: (code) => choose({ picked: code, ofPlan: undefined }),
    pickWay(isByEar) {
      choose({ pickedEar: isByEar });
      // Picked after the sound was turned off in some other game, it would be a silent one.
      if (isByEar) gameSwitches.turn("voice", true);
    },
    setCalm: (calm) => choose({ calm }),
    setThreeLives: (threeLives) => choose({ threeLives }),
    play,
    next() {
      if (clock.now() - missedAt < MISS_GUARD_MS) return false;
      goOn();
      return true;
    },
    pause,
    resume() {
      set({ paused: false });
      void tell();
    },
    repeat() {
      const current = view();
      if (!current) return;
      const wasOn = gameSwitches.get().voice;
      gameSwitches.turn("voice", true);
      if (current.tone !== "play") void voice.say(current.item);
      else if (wasOn) void tell();
    },
    async saveAll() {
      set({ savedAll: null });
      set({ savedAll: (await words.save(unsaved())) ? "done" : "failed" });
    },
    view,
    byEar,
    language,
    seconds() {
      const { game } = get();
      return game ? feedFallSeconds(game) : 0;
    },
    wants() {
      if (!view()?.item.byEar) return t("web.feed.wants");
      return t(get().written ? "web.feed.ear.written" : "web.feed.ear.says");
    },
    shownWord() {
      const now = view();
      return now?.item.byEar && (get().written || now.tone !== "play") ? now.item.answer : "";
    },
    message() {
      const now = view();
      if (!now || now.tone === "play") return "";
      if (now.tone === "fed") {
        const count = get().game?.streak ?? 0;
        return count > 1 ? t("web.feed.fedStreak", { count }) : t("web.feed.fed");
      }
      const { byEar: isHeard, lang, options, right } = now.item;
      const answer = options[right]?.text ?? now.item.answer;
      const given = now.choice === null ? undefined : options[now.choice];
      if (!given) return t("web.feed.late", { answer });
      // The word that was heard stands above with its meaning.
      if (isHeard) return t("web.feed.ear.wrong", { given: given.text, word: given.meaning });
      return given.lang === lang
        ? t("web.feed.wrong", { meaning: given.meaning, answer })
        : t("web.feed.wrongLang", { language: settings.languageName(given.lang), answer });
    },
    played,
    reviewed: () => played().filter(({ item, result }) => result === "fed" && item.due).length,
    playedIn() {
      const [first, ...others] = new Set(get().game?.items.map((item) => item.lang));
      return first && others.length === 0 ? first : ALL_LANGUAGES;
    },
    missed: () =>
      played().flatMap(({ item, result }) =>
        result === "missed" && item.elsewhere && words.stateOf(item) !== "removed" ? [item] : [],
      ),
    unsaved,
    stop() {
      clearTimeout(timer);
      leavePresence();
      voice.close();
    },
  };
}
