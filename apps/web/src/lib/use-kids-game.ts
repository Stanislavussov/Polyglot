import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { haptic } from "../platform/haptics";
import { practiceStep } from "../vue/practice-log";
import { KIDS_GOODNIGHT, KIDS_SOUNDS } from "./kids-content";
import {
  grown,
  type KidsLevel,
  type KidsStep,
  kidsSteps,
  lessonClips,
  lessonOf,
  stepClips,
  stickerAt,
  withRetry,
} from "./kids-lesson";
import { KIDS_LINES, KIDS_PRAISE, type KidsLine, type KidsVoiceLang, lineClip } from "./kids-lines";
import { dayOf, remember } from "./kids-memory";
import { createKidsMusic, type KidsMusic, musicOn, tuneOf } from "./kids-music";
import { type KidsProgress, loadKids, saveKids } from "./kids-store";
import { createKidsVoice, type KidsVoice } from "./kids-voice";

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

/**
 * The rules of kids mode: no lives, no clock, no way to lose. A wrong tap says what was tapped, takes that picture out
 * of the question and asks again, so every question ends with the right answer given by the child.
 */
export function useKidsGame(voice: KidsVoice = createKidsVoice(), music: KidsMusic = createKidsMusic()) {
  let home: KidsVoiceLang = "en";
  const line = (name: KidsLine): string => lineClip(home, name);
  /** Kinds of step whose rule was told on this visit. */
  const explained = new Set<KidsStep["type"]>();
  const phase = ref<"idle" | "loading" | "failed" | "lesson" | "won">("idle");
  const progress = shallowRef<KidsProgress>(loadKids());
  const done = computed(() => progress.value.done);
  /** Before any reading: more time, and the rule before every question. */
  const beginner = (): boolean => progress.value.level === "pictures";
  /** Enough for today: the monster sleeps beside the sticker. */
  const sleepy = ref(false);
  let isNew = false;
  /** What this lesson showed or asked for, and whether without a miss. */
  const played = new Map<string, boolean>();

  const steps = shallowRef<KidsStep[]>([]);
  const index = ref(0);
  const slot = ref(0);
  const mood = ref<"open" | "smile" | "yuck">("open");
  /** Tapped wrongly just now. */
  const wrong = ref<string | null>(null);
  /** Wrong pictures of this question: they fade and cannot be tapped again. */
  const tried = ref<string[]>([]);
  /** Pairs: places of the cards turned over now, and of those already found. */
  const open = ref<number[]>([]);
  const matched = ref<number[]>([]);
  /** Arranging: places of the tiles already put in, in order, and the one that did not fit just now. */
  const placed = ref<number[]>([]);
  const misfit = ref<number | null>(null);
  /** The right answer was given, or a card was seen: taps wait for the next step. */
  const busy = ref(false);
  const troubles = ref(0);
  /** The monster is asking right now. */
  const asking = ref(false);
  /** Right answers so far: each one is celebrated. */
  const cheers = ref(0);

  const step = computed(() => steps.value[index.value] ?? null);
  const answer = computed(() => {
    const now = step.value;
    if (now?.type === "find") return now.item;
    return now?.type === "build" ? (now.sentence.slots[slot.value] ?? null) : null;
  });
  const options = computed(() => {
    const now = step.value;
    if (now?.type === "find") return now.options;
    return now?.type === "build" ? (now.options[slot.value] ?? []) : [];
  });
  const hint = computed(() => {
    const oneLeft = tried.value.length > 0 && tried.value.length >= options.value.length - 1;
    return oneLeft || troubles.value >= HINT_AFTER ? answer.value : null;
  });
  /** The place of the card to turn next, for a child who cannot find the pair. */
  const cardHint = computed(() => {
    const now = step.value;
    if (now?.type !== "pairs" || troubles.value < HINT_AFTER) return null;
    const free = now.cards.map((_, at) => at).filter((at) => !matched.value.includes(at) && !open.value.includes(at));
    const [first] = open.value;
    return (first === undefined ? free[0] : free.find((at) => now.cards[at] === now.cards[first])) ?? null;
  });
  /** The tile that comes next, for a child who cannot find it. */
  const tileHint = computed(() => {
    const now = step.value;
    if (now?.type !== "arrange" || troubles.value < HINT_AFTER) return null;
    const next = now.pieces[placed.value.length];
    return now.tiles.findIndex((tile, at) => tile === next && !placed.value.includes(at));
  });
  const sticker = computed(() => stickerAt(Math.max(0, done.value - 1)));
  /** What this lesson will give. */
  const prize = computed(() => stickerAt(done.value));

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
    const playing = phase.value === "lesson" || (phase.value === "won" && !sleepy.value);
    if (!playing || !musicOn.value) {
      music.stop();
      return;
    }
    music.unlock();
    // The tune lasts through the sticker and changes with the next lesson.
    music.play(tuneOf(phase.value === "won" ? done.value - 1 : done.value));
  }
  watch(musicOn, band);

  const today = (): number => dayOf(new Date());

  /** Written down at every step and every miss: a browser closed in the middle of a lesson says nothing first. */
  function save(over: Partial<KidsProgress> = {}): void {
    progress.value = { ...progress.value, ...over };
    saveKids(progress.value);
  }
  function saveLesson(): void {
    save({ unfinished: { day: today(), isNew, steps: steps.value, index: index.value, played: [...played] } });
  }

  const pause = (part: keyof Pace) =>
    new Promise<void>((resolve) => setTimeout(resolve, PACE[progress.value.level][part]));

  /** The word first and alone, so it is heard clearly; the fun starts after it. */
  async function rejoice(said: readonly string[]): Promise<void> {
    const mine = scene;
    await say(said);
    if (scene !== mine) return;
    voice.cheer(KIDS_SOUNDS[cheers.value % (KIDS_SOUNDS.length - 1)] as string);
    await say([line(KIDS_PRAISE[cheers.value % KIDS_PRAISE.length] as KidsLine)]);
  }

  function note(id: string, clean: boolean): void {
    played.set(id, clean && (played.get(id) ?? true));
  }

  /** Never silent, a written word included: who reads their own language does not read English yet. */
  function question(): string[] {
    const now = step.value;
    if (!now) return [];
    // Half of the sentence is in place: only the missing word is asked for.
    return now.type === "build" && slot.value > 0 && answer.value ? [answer.value] : stepClips(now);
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
      troubles.value += 1;
      void ask();
    }, PACE[progress.value.level].remind);
  }

  /**
   * What to do now, or nothing. Among the pictures it is told before every new question, since a small child forgets a
   * task by the next one; later only the first time a kind of step comes. It comes again when somebody is stuck.
   */
  function rule(now: KidsStep, fresh: boolean): KidsLine | null {
    const known = explained.has(now.type);
    explained.add(now.type);
    const told = !known || now.type === "pairs" || troubles.value === HINT_AFTER || (fresh && beginner());
    if (!told) return null;
    if (now.type !== "find") return now.type;
    // `find` speaks of a picture: not where the answers are written words.
    return now.cue === "picture" || (known && index.value % 2 === 1) ? "show" : "find";
  }

  /**
   * `fresh`: for the first time. Then a new word is said twice with the child's turn between, and at the first
   * level so is a word to find; taps count from the first hearing, or a quick finger would guess before there is a question.
   */
  async function ask(fresh = false): Promise<void> {
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    asking.value = true;
    const now = step.value;
    const told = now ? rule(now, fresh) : null;
    if (told) {
      await say([line(told)]);
      if (scene !== mine) return;
      await pause("breath");
      if (scene !== mine) return;
    }
    await say(question());
    if (scene !== mine) return;
    if (fresh && now?.type !== "meet") busy.value = false;
    if (fresh && (now?.type === "meet" || (now?.type === "find" && beginner()))) {
      asking.value = false;
      await pause("echo");
      if (scene !== mine) return;
      asking.value = true;
      await say(question());
      if (scene !== mine) return;
      busy.value = false;
    }
    asking.value = false;
    remindLater();
  }

  /** Asked again by the child: the monster is patient from the start. */
  function repeat(): void {
    if (busy.value || phase.value !== "lesson") return;
    reminders = 0;
    band();
    void ask();
  }

  async function show(at: number): Promise<void> {
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    index.value = at;
    slot.value = 0;
    troubles.value = 0;
    reminders = 0;
    wrong.value = null;
    tried.value = [];
    open.value = [];
    matched.value = [];
    placed.value = [];
    misfit.value = null;
    mood.value = "open";
    saveLesson();
    // Past the first level a word may be answered at once, but nobody turns a new card before it was heard.
    const now = step.value?.type;
    busy.value = now === "meet" || (beginner() && (now === "find" || now === "build"));
    await pause("look");
    if (scene === mine) await ask(true);
  }

  async function advance(): Promise<void> {
    if (index.value + 1 < steps.value.length) return show(index.value + 1);
    scene += 1;
    const mine = scene;
    const day = today();
    const { knowledge, next: place, lastDay, today: before } = progress.value;
    const finished = (lastDay === day ? before : 0) + 1;
    save({
      done: done.value + 1,
      next: place + (isNew ? 1 : 0),
      lastDay: day,
      today: finished,
      // Once a lesson: three right taps in a row are one thing learned, not three.
      knowledge: remember(knowledge, played, day),
      unfinished: null,
      ...grown(progress.value, [...played.values()].filter((clean) => !clean).length),
    });
    played.clear();
    sleepy.value = finished >= LESSONS_A_DAY;
    phase.value = "won";
    practiceStep("kids", "finished");
    mood.value = "smile";
    haptic("success");
    band();
    restSoon();
    voice.cheer(KIDS_SOUNDS.at(-1) as string);
    await say([line("you-did-it")]);
    if (!sleepy.value || scene !== mine) return;
    await pause("breath");
    if (scene !== mine) return;
    // The line on the screen is for the parent; the child has to hear it.
    await say([line("bye")]);
    if (scene === mine) voice.cheer(KIDS_GOODNIGHT);
  }

  function next(): void {
    if (phase.value !== "lesson" || step.value?.type !== "meet" || busy.value) return;
    haptic("tap");
    band();
    note(step.value.item, true);
    void advance();
  }

  async function tap(option: string): Promise<void> {
    const right = answer.value;
    if (phase.value !== "lesson" || busy.value || !right || tried.value.includes(option)) return;
    clearTimeout(reminder);
    band();
    asking.value = false;
    scene += 1;
    const mine = scene;
    reminders = 0;
    if (option !== right) {
      troubles.value += 1;
      // Once a question: the easier second try comes back a little later in this lesson.
      if (tried.value.length === 0) steps.value = withRetry(steps.value, index.value);
      tried.value = [...tried.value, option];
      note(right, false);
      saveLesson();
      wrong.value = option;
      mood.value = "yuck";
      haptic("tick");
      await say([option, line("oops")]);
      if (scene !== mine) return;
      wrong.value = null;
      mood.value = "open";
      await pause("breath");
      if (scene === mine) await ask();
      return;
    }
    busy.value = true;
    wrong.value = null;
    mood.value = "smile";
    cheers.value += 1;
    haptic("success");
    note(right, true);
    const now = step.value;
    if (now?.type === "build" && slot.value === 0) {
      await say([right]);
      if (scene !== mine) return;
      slot.value = 1;
      troubles.value = 0;
      tried.value = [];
      mood.value = "open";
      busy.value = false;
      await ask();
      return;
    }
    if (now?.type === "build") slot.value = 2;
    await rejoice(now?.type === "build" ? [right, now.sentence.id] : [right]);
    if (scene !== mine) return;
    await pause("rest");
    if (scene === mine) await advance();
  }

  /** Arranging: puts the tile at this place next. */
  async function put(at: number): Promise<void> {
    const now = step.value;
    if (now?.type !== "arrange" || phase.value !== "lesson" || busy.value || placed.value.includes(at)) return;
    clearTimeout(reminder);
    band();
    asking.value = false;
    scene += 1;
    const mine = scene;
    reminders = 0;
    // One picture is one word to learn; the words of a sentence are not counted.
    const word = now.pictures.length === 1 ? now.clip : null;
    // Compared by what is on the tile: a word may need the same letter twice.
    if (now.tiles[at] !== now.pieces[placed.value.length]) {
      troubles.value += 1;
      misfit.value = at;
      mood.value = "yuck";
      haptic("tick");
      if (word && troubles.value >= HINT_AFTER) note(word, false);
      await say([line("oops")]);
      if (scene !== mine) return;
      misfit.value = null;
      mood.value = "open";
      remindLater();
      return;
    }
    placed.value = [...placed.value, at];
    troubles.value = 0;
    misfit.value = null;
    mood.value = "smile";
    haptic("tap");
    if (placed.value.length < now.pieces.length) return remindLater();
    busy.value = true;
    cheers.value += 1;
    haptic("success");
    if (word) note(word, true);
    await rejoice([now.clip]);
    if (scene !== mine) return;
    await pause("rest");
    if (scene === mine) await advance();
  }

  /** Pairs: turns the card at this place over. */
  async function turn(at: number): Promise<void> {
    const now = step.value;
    const card = now?.type === "pairs" ? now.cards[at] : undefined;
    if (now?.type !== "pairs" || !card || phase.value !== "lesson" || busy.value) return;
    if (open.value.includes(at) || matched.value.includes(at)) return;
    clearTimeout(reminder);
    band();
    asking.value = false;
    scene += 1;
    const mine = scene;
    reminders = 0;
    const [first] = open.value;
    open.value = [...open.value, at];
    haptic("tap");
    if (first === undefined) {
      await say([card]);
      if (scene === mine) remindLater();
      return;
    }
    busy.value = true;
    const same = now.cards[first] === card;
    if (same) {
      matched.value = [...matched.value, first, at];
      open.value = [];
      troubles.value = 0;
      mood.value = "smile";
      cheers.value += 1;
      haptic("success");
    }
    const full = matched.value.length === now.cards.length;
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
      open.value = [];
      troubles.value += 1;
    }
    mood.value = "open";
    busy.value = false;
    remindLater();
  }

  /** The lesson left today, from the step it was left at; else a new one. */
  function deal(): { steps: KidsStep[]; index: number; resumed: boolean } {
    const day = today();
    played.clear();
    const left = progress.value.unfinished;
    if (left?.day === day) {
      isNew = left.isNew;
      for (const [id, clean] of left.played) played.set(id, clean);
      return { steps: left.steps, index: left.index, resumed: true };
    }
    // Yesterday's half a lesson still counts: what it showed is asked for today, not shown again.
    if (left) save({ knowledge: remember(progress.value.knowledge, new Map(left.played), left.day), unfinished: null });
    const { knowledge } = progress.value;
    const lesson = lessonOf(progress.value, knowledge, day);
    isNew = lesson.kind !== "review";
    return { steps: kidsSteps(lesson, knowledge, day, Math.random, progress.value.level), index: 0, resumed: false };
  }

  /** Call inside a tap: the first sound needs one. */
  async function start(): Promise<void> {
    voice.unlock();
    music.unlock();
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    phase.value = "loading";
    const dealt = deal();
    try {
      const lines = (Object.keys(KIDS_LINES[home]) as KidsLine[]).map(line);
      const noises = [...KIDS_SOUNDS, KIDS_GOODNIGHT];
      await voice.load([...lessonClips(dealt.steps), ...noises, ...lines]);
    } catch {
      if (scene === mine) phase.value = "failed";
      return;
    }
    if (scene !== mine) return;
    steps.value = dealt.steps;
    index.value = dealt.index;
    slot.value = 0;
    busy.value = true;
    mood.value = "smile";
    sleepy.value = false;
    phase.value = "lesson";
    if (!dealt.resumed) practiceStep("kids", "started");
    band();
    await say([line("lets-play")]);
    if (scene === mine) await show(dealt.index);
  }

  function hush(): void {
    asking.value = false;
    scene += 1;
    clearTimeout(reminder);
    voice.stop();
    music.stop();
  }

  function leave(): void {
    hush();
    if (phase.value === "lesson") saveLesson();
    phase.value = "idle";
  }

  /** The language the monster explains in. Before a lesson, never during one. */
  function speak(lang: KidsVoiceLang): void {
    if (lang === home || (phase.value !== "idle" && phase.value !== "failed")) return;
    home = lang;
    // Told once in a language the child may not know, the rules were not told.
    explained.clear();
  }

  /** Back from another app: a step cut short is asked again from its beginning. */
  function resume(): void {
    band();
    if (phase.value === "lesson") void show(index.value);
  }

  onScopeDispose(hush);

  return {
    asking,
    cardHint,
    cheers,
    matched,
    misfit,
    placed,
    prize,
    put,
    tileHint,
    open,
    tried,
    turn,
    answer,
    busy,
    done,
    hint,
    hush,
    index,
    leave,
    mood,
    next,
    options,
    phase,
    repeat,
    resume,
    sleepy,
    slot,
    speak,
    start,
    step,
    steps,
    sticker,
    tap,
    wrong,
  };
}
