import { computed, onScopeDispose, ref, shallowRef } from "vue";
import { haptic } from "./haptics";
import { KIDS_PRAISE } from "./kids-content";
import { type KidsLevel, type KidsStep, kidsSteps, lessonClips, stepClips, stickerAt, withRetry } from "./kids-lesson";
import { remember } from "./kids-memory";
import { loadKids, saveKids } from "./kids-store";
import { createKidsVoice, type KidsVoice } from "./kids-voice";

/** A child who does nothing hears the question again, a few times, then the monster waits quietly. */
const REMIND_MS = 7000;
const REMINDERS = 3;
/** Wrong taps, reminders or pairs that did not match after which the right picture starts to bounce: nobody can get stuck. */
const HINT_AFTER = 2;
/** Two different cards stay open this long, so the child can see where they are. */
const LOOK_MS = 700;
const BREATH_MS = 350;

/**
 * The rules of kids mode: no lives, no clock, no way to lose. A wrong tap says what was tapped, takes that picture out
 * of the question and asks again, so every question ends with the right answer given by the child.
 */
export function useKidsGame(voice: KidsVoice = createKidsVoice()) {
  const saved = loadKids();
  let level: KidsLevel = "little";
  const phase = ref<"idle" | "loading" | "failed" | "lesson" | "won">("idle");
  const done = ref(saved.done);
  let knowledge = saved.knowledge;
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

  // Raised by everything that changes the scene, so an earlier wait never acts on a later one.
  let scene = 0;
  let reminder: ReturnType<typeof setTimeout> | undefined;
  let reminders = 0;

  const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, BREATH_MS));

  function note(id: string, clean: boolean): void {
    played.set(id, clean && (played.get(id) ?? true));
  }

  /** Written down once a lesson, also one left halfway: three right taps in a row are one thing learned, not three. */
  function keep(): void {
    knowledge = remember(knowledge, played, done.value);
    played.clear();
  }

  function question(aloud: boolean): string[] {
    const now = step.value;
    if (!now) return [];
    // A word to read is first left to the child; hearing it is the help.
    if (now.type === "find" && now.cue === "word" && !aloud) return [];
    // Half of the sentence is in place: only the missing word is asked for.
    return now.type === "build" && slot.value > 0 && answer.value ? [answer.value] : stepClips(now);
  }

  function remindLater(): void {
    clearTimeout(reminder);
    if (step.value?.type === "meet" || reminders >= REMINDERS) return;
    reminder = setTimeout(() => {
      reminders += 1;
      troubles.value += 1;
      void ask();
    }, REMIND_MS);
  }

  async function ask(aloud = true): Promise<void> {
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    await voice.say(question(aloud));
    if (scene === mine) remindLater();
  }

  /** Asked again by the child: the monster is patient from the start. */
  function repeat(): void {
    if (busy.value || phase.value !== "lesson") return;
    reminders = 0;
    void ask();
  }

  async function show(at: number): Promise<void> {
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
    // A new card is heard to its end before a quick finger can turn it.
    busy.value = step.value?.type === "meet";
    await ask(false);
    if (index.value === at && step.value?.type === "meet") busy.value = false;
  }

  async function advance(): Promise<void> {
    if (index.value + 1 < steps.value.length) return show(index.value + 1);
    scene += 1;
    keep();
    done.value += 1;
    saveKids({ done: done.value, knowledge }, level);
    phase.value = "won";
    mood.value = "smile";
    haptic("success");
    await voice.say(["you-did-it"]);
  }

  function next(): void {
    if (phase.value !== "lesson" || step.value?.type !== "meet" || busy.value) return;
    haptic("tap");
    note(step.value.item, true);
    void advance();
  }

  async function tap(option: string): Promise<void> {
    const right = answer.value;
    if (phase.value !== "lesson" || busy.value || !right || tried.value.includes(option)) return;
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    reminders = 0;
    if (option !== right) {
      troubles.value += 1;
      // Once a question: the easier second try comes back a little later in this lesson.
      if (tried.value.length === 0) steps.value = withRetry(steps.value, index.value);
      tried.value = [...tried.value, option];
      note(right, false);
      wrong.value = option;
      mood.value = "yuck";
      haptic("tick");
      await voice.say([option, "oops"]);
      if (scene !== mine) return;
      wrong.value = null;
      mood.value = "open";
      await breathe();
      if (scene === mine) await ask();
      return;
    }
    busy.value = true;
    wrong.value = null;
    mood.value = "smile";
    haptic("success");
    note(right, true);
    const now = step.value;
    if (now?.type === "build" && slot.value === 0) {
      await voice.say([right]);
      if (scene !== mine) return;
      slot.value = 1;
      troubles.value = 0;
      tried.value = [];
      mood.value = "open";
      busy.value = false;
      return ask();
    }
    const praise = KIDS_PRAISE[index.value % KIDS_PRAISE.length] as string;
    if (now?.type === "build") slot.value = 2;
    await voice.say(now?.type === "build" ? [right, now.sentence.id, praise] : [right, praise]);
    if (scene !== mine) return;
    await breathe();
    if (scene === mine) await advance();
  }

  /** Arranging: puts the tile at this place next. */
  async function put(at: number): Promise<void> {
    const now = step.value;
    if (now?.type !== "arrange" || phase.value !== "lesson" || busy.value || placed.value.includes(at)) return;
    clearTimeout(reminder);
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
      await voice.say(["oops"]);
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
    haptic("success");
    if (word) note(word, true);
    await voice.say([now.clip, KIDS_PRAISE[index.value % KIDS_PRAISE.length] as string]);
    if (scene !== mine) return;
    await breathe();
    if (scene === mine) await advance();
  }

  /** Pairs: turns the card at this place over. */
  async function turn(at: number): Promise<void> {
    const now = step.value;
    const card = now?.type === "pairs" ? now.cards[at] : undefined;
    if (now?.type !== "pairs" || !card || phase.value !== "lesson" || busy.value) return;
    if (open.value.includes(at) || matched.value.includes(at)) return;
    clearTimeout(reminder);
    scene += 1;
    const mine = scene;
    reminders = 0;
    const [first] = open.value;
    open.value = [...open.value, at];
    haptic("tap");
    if (first === undefined) {
      await voice.say([card]);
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
      haptic("success");
    }
    const full = matched.value.length === now.cards.length;
    await voice.say(same ? [card, KIDS_PRAISE[(matched.value.length / 2) % KIDS_PRAISE.length] as string] : [card]);
    if (scene !== mine) return;
    if (full) {
      await breathe();
      if (scene === mine) await advance();
      return;
    }
    if (!same) {
      await new Promise<void>((resolve) => setTimeout(resolve, LOOK_MS));
      if (scene !== mine) return;
      open.value = [];
      troubles.value += 1;
    }
    mood.value = "open";
    busy.value = false;
    remindLater();
  }

  /** Call inside a tap: the first sound needs one. */
  async function start(): Promise<void> {
    voice.unlock();
    scene += 1;
    const mine = scene;
    phase.value = "loading";
    played.clear();
    const dealt = kidsSteps(done.value, knowledge, Math.random, level);
    try {
      await voice.load([...lessonClips(dealt), ...KIDS_PRAISE, "oops", "lets-play", "you-did-it"]);
    } catch {
      if (scene === mine) phase.value = "failed";
      return;
    }
    if (scene !== mine) return;
    steps.value = dealt;
    index.value = 0;
    slot.value = 0;
    busy.value = true;
    mood.value = "smile";
    phase.value = "lesson";
    await voice.say(["lets-play"]);
    if (scene === mine) await show(0);
  }

  function hush(): void {
    scene += 1;
    clearTimeout(reminder);
    voice.stop();
  }

  function leave(): void {
    hush();
    keep();
    saveKids({ done: done.value, knowledge }, level);
    phase.value = "idle";
  }

  /** Before a lesson, never during one. */
  function choose(next: KidsLevel): void {
    if (phase.value !== "idle" && phase.value !== "failed") return;
    level = next;
    const own = loadKids(level);
    done.value = own.done;
    knowledge = own.knowledge;
    phase.value = "idle";
  }

  /** Back from another app: a step cut short is asked again from its beginning. */
  function resume(): void {
    if (phase.value === "lesson") void show(index.value);
  }

  onScopeDispose(hush);

  return {
    cardHint,
    choose,
    matched,
    misfit,
    placed,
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
    slot,
    start,
    step,
    steps,
    sticker,
    tap,
    wrong,
  };
}
