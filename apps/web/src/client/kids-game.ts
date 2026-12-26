import {
  grown,
  type KidsLevel,
  type KidsStep,
  kidsSteps,
  lessonClips,
  lessonOf,
  stepClips,
  stickerAt,
  tuneOf,
  withRetry,
} from "../lib/kids-lesson";
import { KIDS_LINES, KIDS_PRAISE, type KidsLine, type KidsVoiceLang, lineClip } from "../lib/kids-lines";
import { dayOf, remember } from "../lib/kids-memory";
import { KIDS_GOODNIGHT, KIDS_SOUNDS } from "../lib/kids-sounds";
import type { KidsSounds } from "./game-ports";
import { type KidsProgress, loadKids, loadKidsVoiceLang, saveKids, saveKidsVoiceLang } from "./kids-store";
import type { Language } from "./language";
import type { DeviceStorage, Haptics, Presence, Texts } from "./ports";
import type { Practice } from "./practice";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

const MUSIC_KEY = "polyglot.kids.music";

/**
 * The silences of a lesson, in milliseconds. A small child needs several times longer than an adult to hear, look and
 * decide; to a grown-up beside them the first level should feel a little too slow.
 */
interface Pace {
  /** New pictures are looked at before anybody speaks. */
  look: number;
  /** Between two languages, so the English word stands alone. */
  breath: number;
  /** After an English word: the child's turn to say it, or to search, before it comes again. */
  echo: number;
  /** After the praise, before the next question. */
  rest: number;
  /** Two different cards stay open this long, so the child can see where they are. */
  cards: number;
  /** A child who does nothing hears the question again, a few times, then the monster waits quietly. */
  remind: number;
}
const PACE: Record<KidsLevel, Pace> = {
  pictures: { look: 900, breath: 800, echo: 2000, rest: 1500, cards: 1800, remind: 10_000 },
  words: { look: 600, breath: 600, echo: 1600, rest: 1100, cards: 1500, remind: 9000 },
  spelling: { look: 400, breath: 500, echo: 1200, rest: 800, cards: 1200, remind: 8000 },
};
const REMINDERS = 3;
/** Wrong taps, reminders or pairs that did not match after which the right picture starts to bounce: nobody can get stuck. */
const HINT_AFTER = 2;
/** Nobody answers for this long: a phone left on a sofa must not go on playing. */
const EMPTY_ROOM_MS = 15_000;
/** Five to ten minutes: after these the monster falls asleep. One more is allowed, but no longer the obvious next thing. */
const LESSONS_A_DAY = 3;

export interface KidsState {
  phase: "idle" | "loading" | "failed" | "lesson" | "won";
  progress: KidsProgress;
  /** Enough for today: the monster sleeps beside the sticker. */
  sleepy: boolean;
  steps: KidsStep[];
  index: number;
  slot: number;
  mood: "open" | "smile" | "yuck";
  /** Tapped wrongly just now. */
  wrong: string | null;
  /** Wrong pictures of this question: they fade and cannot be tapped again. */
  tried: string[];
  /** Pairs: places of the cards turned over now, and of those already found. */
  open: number[];
  matched: number[];
  /** Arranging: places of the tiles already put in, in order, and the one that did not fit just now. */
  placed: number[];
  misfit: number | null;
  /** The right answer was given, or a card was seen: taps wait for the next step. */
  busy: boolean;
  troubles: number;
  /** The monster is asking right now. */
  asking: boolean;
  /** Right answers so far: each one is celebrated. */
  cheers: number;
  /** The language the monster explains in. */
  voiceLang: KidsVoiceLang;
  /** Music plays behind a lesson, if the parent wants it. */
  music: boolean;
}

interface KidsPorts {
  haptics: Haptics;
  kidsSounds: KidsSounds;
  language: Pick<Language, "code">;
  practice: Pick<Practice, "step">;
  presence: Pick<Presence, "follow">;
  settings: Pick<SettingsScreen, "get">;
  storage: DeviceStorage;
  texts: Pick<Texts, "ofDevice">;
}

export interface KidsGame extends Store<KidsState> {
  step: () => KidsStep | null;
  /** The right answer to the question asked now. */
  answer: () => string | null;
  options: () => readonly string[];
  /** What to point out to a child who is stuck: an answer, a card to turn, a tile to put next. */
  hint: () => string | null;
  cardHint: () => number | null;
  tileHint: () => number | null;
  /** Lessons done so far: each gave a sticker. */
  done: () => number;
  /** The sticker of the last lesson, and the one this lesson will give. */
  sticker: () => string;
  prize: () => string;
  /** Call inside a tap: the first sound needs one. */
  start: () => Promise<void>;
  leave: () => void;
  repeat: () => void;
  next: () => void;
  tap: (option: string) => Promise<void>;
  put: (at: number) => Promise<void>;
  turn: (at: number) => Promise<void>;
  setMusic: (on: boolean) => void;
  /** The parent's pick, from the next lesson on. */
  pickVoice: (lang: KidsVoiceLang) => void;
  stop: () => void;
}

/**
 * The rules of kids mode: no lives, no clock, no way to lose. A wrong tap says what was tapped, takes that picture out
 * of the question and asks again, so every question ends with the right answer given by the child.
 */
export function createKidsGame(ports: KidsPorts): KidsGame {
  const { haptics, kidsSounds, language, practice, presence, settings, storage, texts } = ports;
  const voice = kidsSounds.voice();
  const music = kidsSounds.music();
  const { get, set, subscribe } = createStore<KidsState>({
    phase: "idle",
    progress: loadKids(storage),
    sleepy: false,
    steps: [],
    index: 0,
    slot: 0,
    mood: "open",
    wrong: null,
    tried: [],
    open: [],
    matched: [],
    placed: [],
    misfit: null,
    busy: false,
    troubles: 0,
    asking: false,
    cheers: 0,
    voiceLang: loadKidsVoiceLang(storage, settings.get().settings?.nativeLang, language.code(), texts.ofDevice()),
    music: storage.get(MUSIC_KEY) !== "off",
  });
  /** The voice of this lesson: another pick waits for the next one. */
  let home = get().voiceLang;
  const line = (name: KidsLine): string => lineClip(home, name);
  /** Kinds of step whose rule was told on this visit. */
  const explained = new Set<KidsStep["type"]>();
  const done = () => get().progress.done;
  /** Before any reading: more time, and the rule before every question. */
  const beginner = (): boolean => get().progress.level === "pictures";
  let isNew = false;
  /** What this lesson showed or asked for, and whether without a miss. */
  const played = new Map<string, boolean>();

  const step = () => get().steps[get().index] ?? null;
  const answer = (): string | null => {
    const now = step();
    if (now?.type === "find") return now.item;
    return now?.type === "build" ? (now.sentence.slots[get().slot] ?? null) : null;
  };
  const options = () => {
    const now = step();
    if (now?.type === "find") return now.options;
    return now?.type === "build" ? (now.options[get().slot] ?? []) : [];
  };
  const hint = () => {
    const oneLeft = get().tried.length > 0 && get().tried.length >= options().length - 1;
    return oneLeft || get().troubles >= HINT_AFTER ? answer() : null;
  };
  /** The place of the card to turn next, for a child who cannot find the pair. */
  const cardHint = () => {
    const now = step();
    if (now?.type !== "pairs" || get().troubles < HINT_AFTER) return null;
    const free = now.cards.map((_, at) => at).filter((at) => !get().matched.includes(at) && !get().open.includes(at));
    const [first] = get().open;
    return (first === undefined ? free[0] : free.find((at) => now.cards[at] === now.cards[first])) ?? null;
  };
  /** The tile that comes next, for a child who cannot find it. */
  const tileHint = () => {
    const now = step();
    if (now?.type !== "arrange" || get().troubles < HINT_AFTER) return null;
    const next = now.pieces[get().placed.length];
    return now.tiles.findIndex((tile, at) => tile === next && !get().placed.includes(at));
  };
  const sticker = () => stickerAt(Math.max(0, done() - 1));
  const prize = () => stickerAt(done());

  // Raised by everything that changes the scene, so an earlier wait never acts on a later one.
  let scene = 0;
  let reminder: ReturnType<typeof setTimeout> | undefined;
  let reminders = 0;

  let speaking = 0;
  /** The music steps back while somebody speaks. What is cut short ends too, so the count always returns to nothing. */
  async function say(clips: readonly string[]): Promise<void> {
    speaking += 1;
    music.duck(true);
    await voice.say(clips);
    speaking -= 1;
    if (speaking === 0) music.duck(false);
  }

  /** Plays while a child plays: not over a sleeping monster, and not to an empty room (`remindLater`). */
  function band(): void {
    const playing = get().phase === "lesson" || (get().phase === "won" && !get().sleepy);
    if (!playing || !get().music) {
      music.stop();
      return;
    }
    music.unlock();
    // The tune lasts through the sticker and changes with the next lesson.
    music.play(tuneOf(get().phase === "won" ? done() - 1 : done()));
  }

  const today = (): number => dayOf(new Date());

  /** Written down at every step and every miss: a browser closed in the middle of a lesson says nothing first. */
  function save(over: Partial<KidsProgress> = {}): void {
    set({ progress: { ...get().progress, ...over } });
    saveKids(storage, get().progress);
  }
  function saveLesson(): void {
    save({ unfinished: { day: today(), isNew, steps: get().steps, index: get().index, played: [...played] } });
  }

  const pause = (part: keyof Pace) =>
    new Promise<void>((resolve) => setTimeout(resolve, PACE[get().progress.level][part]));

  /** The word first and alone, so it is heard clearly; the fun starts after it. */
  async function rejoice(said: readonly string[]): Promise<void> {
    const mine = scene;
    await say(said);
    if (scene !== mine) return;
    voice.cheer(KIDS_SOUNDS[get().cheers % (KIDS_SOUNDS.length - 1)] as string);
    await say([line(KIDS_PRAISE[get().cheers % KIDS_PRAISE.length] as KidsLine)]);
  }

  function note(id: string, clean: boolean): void {
    played.set(id, clean && (played.get(id) ?? true));
  }

  /** Never silent, a written word included: who reads their own language does not read English yet. */
  function question(): string[] {
    const now = step();
    if (!now) return [];
    // Half of the sentence is in place: only the missing word is asked for.
    const missing = now.type === "build" && get().slot > 0 ? answer() : null;
    return missing ? [missing] : stepClips(now);
  }

  function restSoon(): void {
    clearTimeout(reminder);
    reminder = setTimeout(() => music.stop(), EMPTY_ROOM_MS);
  }

  function remindLater(): void {
    clearTimeout(reminder);
    if (reminders >= REMINDERS) {
      restSoon();
      return;
    }
    reminder = setTimeout(() => {
      reminders += 1;
      set({ troubles: get().troubles + 1 });
      void ask();
    }, PACE[get().progress.level].remind);
  }

  /**
   * What to do now, or nothing. Among the pictures it is told before every new question, since a small child forgets a
   * task by the next one; later only the first time a kind of step comes. It comes again when somebody is stuck.
   */
  function rule(now: KidsStep, fresh: boolean): KidsLine | null {
    const known = explained.has(now.type);
    explained.add(now.type);
    const told = !known || now.type === "pairs" || get().troubles === HINT_AFTER || (fresh && beginner());
    if (!told) return null;
    if (now.type !== "find") return now.type;
    // `find` speaks of a picture: not where the answers are written words.
    return now.cue === "picture" || (known && get().index % 2 === 1) ? "show" : "find";
  }

  /**
   * `fresh`: for the first time. Then a new word is said twice with the child's turn between, and at the first
   * level so is a word to find; taps count from the first hearing, or a quick finger would guess before there is a question.
   */
  async function ask(fresh = false): Promise<void> {
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    set({ asking: true });
    const now = step();
    const told = now ? rule(now, fresh) : null;
    if (told) {
      await say([line(told)]);
      if (scene !== mine) return;
      await pause("breath");
      if (scene !== mine) return;
    }
    await say(question());
    if (scene !== mine) return;
    if (fresh && now?.type !== "meet") set({ busy: false });
    if (fresh && (now?.type === "meet" || (now?.type === "find" && beginner()))) {
      set({ asking: false });
      await pause("echo");
      if (scene !== mine) return;
      set({ asking: true });
      await say(question());
      if (scene !== mine) return;
      set({ busy: false });
    }
    set({ asking: false });
    remindLater();
  }

  /** Asked again by the child: the monster is patient from the start. */
  function repeat(): void {
    if (get().busy || get().phase !== "lesson") return;
    reminders = 0;
    band();
    void ask();
  }

  async function show(at: number): Promise<void> {
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    set({ index: at, slot: 0, troubles: 0 });
    reminders = 0;
    set({ wrong: null, tried: [], open: [], matched: [], placed: [], misfit: null, mood: "open" });
    saveLesson();
    // Past the first level a word may be answered at once, but nobody turns a new card before it was heard.
    const now = step()?.type;
    set({ busy: now === "meet" || (beginner() && (now === "find" || now === "build")) });
    await pause("look");
    if (scene === mine) await ask(true);
  }

  async function advance(): Promise<void> {
    if (get().index + 1 < get().steps.length) return show(get().index + 1);
    scene += 1;
    const mine = scene;
    const day = today();
    const { knowledge, next: place, lastDay, today: before } = get().progress;
    const finished = (lastDay === day ? before : 0) + 1;
    save({
      done: done() + 1,
      next: place + (isNew ? 1 : 0),
      lastDay: day,
      today: finished,
      // Once a lesson: three right taps in a row are one thing learned, not three.
      knowledge: remember(knowledge, played, day),
      unfinished: null,
      ...grown(get().progress, [...played.values()].filter((clean) => !clean).length),
    });
    played.clear();
    set({ sleepy: finished >= LESSONS_A_DAY, phase: "won" });
    practice.step("kids", "finished");
    set({ mood: "smile" });
    haptics.play("success");
    band();
    restSoon();
    voice.cheer(KIDS_SOUNDS.at(-1) as string);
    await say([line("you-did-it")]);
    if (!get().sleepy || scene !== mine) return;
    await pause("breath");
    if (scene !== mine) return;
    // The line on the screen is for the parent; the child has to hear it.
    await say([line("bye")]);
    if (scene === mine) voice.cheer(KIDS_GOODNIGHT);
  }

  function next(): void {
    const now = step();
    if (get().phase !== "lesson" || now?.type !== "meet" || get().busy) return;
    haptics.play("tap");
    band();
    note(now.item, true);
    void advance();
  }

  async function tap(option: string): Promise<void> {
    const right = answer();
    if (get().phase !== "lesson" || get().busy || !right || get().tried.includes(option)) return;
    clearTimeout(reminder);
    band();
    set({ asking: false });
    scene += 1;
    const mine = scene;
    reminders = 0;
    if (option !== right) {
      set({ troubles: get().troubles + 1 });
      // Once a question: the easier second try comes back a little later in this lesson.
      if (get().tried.length === 0) set({ steps: withRetry(get().steps, get().index) });
      set({ tried: [...get().tried, option] });
      note(right, false);
      saveLesson();
      set({ wrong: option, mood: "yuck" });
      haptics.play("tick");
      await say([option, line("oops")]);
      if (scene !== mine) return;
      set({ wrong: null, mood: "open" });
      await pause("breath");
      if (scene === mine) await ask();
      return;
    }
    set({ busy: true, wrong: null, mood: "smile", cheers: get().cheers + 1 });
    haptics.play("success");
    note(right, true);
    const now = step();
    if (now?.type === "build" && get().slot === 0) {
      await say([right]);
      if (scene !== mine) return;
      set({ slot: 1, troubles: 0, tried: [], mood: "open", busy: false });
      await ask();
      return;
    }
    if (now?.type === "build") set({ slot: 2 });
    await rejoice(now?.type === "build" ? [right, now.sentence.id] : [right]);
    if (scene !== mine) return;
    await pause("rest");
    if (scene === mine) await advance();
  }

  /** Arranging: puts the tile at this place next. */
  async function put(at: number): Promise<void> {
    const now = step();
    if (now?.type !== "arrange" || get().phase !== "lesson" || get().busy || get().placed.includes(at)) return;
    clearTimeout(reminder);
    band();
    set({ asking: false });
    scene += 1;
    const mine = scene;
    reminders = 0;
    // One picture is one word to learn; the words of a sentence are not counted.
    const word = now.pictures.length === 1 ? now.clip : null;
    // Compared by what is on the tile: a word may need the same letter twice.
    if (now.tiles[at] !== now.pieces[get().placed.length]) {
      set({ troubles: get().troubles + 1, misfit: at, mood: "yuck" });
      haptics.play("tick");
      if (word && get().troubles >= HINT_AFTER) note(word, false);
      await say([line("oops")]);
      if (scene !== mine) return;
      set({ misfit: null, mood: "open" });
      remindLater();
      return;
    }
    set({ placed: [...get().placed, at], troubles: 0, misfit: null, mood: "smile" });
    haptics.play("tap");
    if (get().placed.length < now.pieces.length) return remindLater();
    set({ busy: true, cheers: get().cheers + 1 });
    haptics.play("success");
    if (word) note(word, true);
    await rejoice([now.clip]);
    if (scene !== mine) return;
    await pause("rest");
    if (scene === mine) await advance();
  }

  /** Pairs: turns the card at this place over. */
  async function turn(at: number): Promise<void> {
    const now = step();
    const card = now?.type === "pairs" ? now.cards[at] : undefined;
    if (now?.type !== "pairs" || !card || get().phase !== "lesson" || get().busy) return;
    if (get().open.includes(at) || get().matched.includes(at)) return;
    clearTimeout(reminder);
    band();
    set({ asking: false });
    scene += 1;
    const mine = scene;
    reminders = 0;
    const [first] = get().open;
    set({ open: [...get().open, at] });
    haptics.play("tap");
    if (first === undefined) {
      await say([card]);
      if (scene === mine) remindLater();
      return;
    }
    set({ busy: true });
    const same = now.cards[first] === card;
    if (same) {
      set({ matched: [...get().matched, first, at], open: [], troubles: 0, mood: "smile", cheers: get().cheers + 1 });
      haptics.play("success");
    }
    const full = get().matched.length === now.cards.length;
    await (same ? rejoice([card]) : say([card]));
    if (scene !== mine) return;
    if (full) {
      await pause("rest");
      if (scene === mine) await advance();
      return;
    }
    if (!same) {
      await pause("cards");
      if (scene !== mine) return;
      set({ open: [], troubles: get().troubles + 1 });
    }
    set({ mood: "open", busy: false });
    remindLater();
  }

  /** The lesson left today, from the step it was left at; else a new one. */
  function deal(): { steps: KidsStep[]; index: number; resumed: boolean } {
    const day = today();
    played.clear();
    const left = get().progress.unfinished;
    if (left?.day === day) {
      isNew = left.isNew;
      for (const [id, clean] of left.played) played.set(id, clean);
      return { steps: left.steps, index: left.index, resumed: true };
    }
    // Yesterday's half a lesson still counts: what it showed is asked for today, not shown again.
    if (left) save({ knowledge: remember(get().progress.knowledge, new Map(left.played), left.day), unfinished: null });
    const { knowledge } = get().progress;
    const lesson = lessonOf(get().progress, knowledge, day);
    isNew = lesson.kind !== "review";
    return { steps: kidsSteps(lesson, knowledge, day, Math.random, get().progress.level), index: 0, resumed: false };
  }

  async function start(): Promise<void> {
    voice.unlock();
    music.unlock();
    // Told once in a language the child may not know, the rules were not told.
    if (home !== get().voiceLang) explained.clear();
    home = get().voiceLang;
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    set({ phase: "loading" });
    const dealt = deal();
    try {
      const lines = (Object.keys(KIDS_LINES[home]) as KidsLine[]).map(line);
      const noises = [...KIDS_SOUNDS, KIDS_GOODNIGHT];
      await voice.load([...lessonClips(dealt.steps), ...noises, ...lines]);
    } catch {
      if (scene === mine) set({ phase: "failed" });
      return;
    }
    if (scene !== mine) return;
    set({ steps: dealt.steps, index: dealt.index, slot: 0, busy: true, mood: "smile", sleepy: false, phase: "lesson" });
    if (!dealt.resumed) practice.step("kids", "started");
    band();
    await say([line("lets-play")]);
    if (scene === mine) await show(dealt.index);
  }

  function hush(): void {
    set({ asking: false });
    scene += 1;
    clearTimeout(reminder);
    voice.stop();
    music.stop();
  }

  function leave(): void {
    hush();
    if (get().phase === "lesson") saveLesson();
    set({ phase: "idle" });
  }

  /** Back from another app: a step cut short is asked again from its beginning. */
  function resume(): void {
    band();
    if (get().phase === "lesson") void show(get().index);
  }

  const leavePresence = presence.follow((here) => (here ? resume() : hush()));

  return {
    get,
    subscribe,
    step,
    answer,
    options,
    hint,
    cardHint,
    tileHint,
    done,
    sticker,
    prize,
    start,
    leave,
    repeat,
    next,
    tap,
    put,
    turn,
    setMusic(on) {
      storage.set(MUSIC_KEY, on ? "on" : "off");
      set({ music: on });
      band();
    },
    pickVoice(voiceLang) {
      saveKidsVoiceLang(storage, voiceLang);
      set({ voiceLang });
    },
    stop() {
      leavePresence();
      hush();
    },
  };
}
