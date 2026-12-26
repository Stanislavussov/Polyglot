import { type PhraseGap, phraseGaps, type RunPhrase } from "@polyglot/core/run-phrases";

/**
 * The rules of the run, without a picture: tests play whole runs of it. Distances are metres, times are seconds.
 */

/** Each stretch is faster and puts more rows of obstacles before a gate. */
const STEPS = [
  { speed: 12.5, rows: 1, gap: 1.35 },
  { speed: 14.5, rows: 2, gap: 1.25 },
  { speed: 16.5, rows: 3, gap: 1.15 },
] as const;

/** Seconds from the words to their gate. It never shrinks as the run gets faster: the run teaches words, not reactions (owner, 2026-12-24). */
const CHOOSE = { usual: 4.5, calm: 6.5 };

/** One character per lane: j is jumped over, s slid under, T a standing stack of books, M one that comes closer, a dot is free. */
const ROWS = [
  ["j..", ".j.", "..j", "T..", "..T", ".T.", "jj.", ".jj"],
  ["jjj", "sss", "T.T", "TT.", ".TT", "TjT", "Ts.", ".sT", "jTj"],
  ["M.T", "T.M", "TsT", "MjM", "sTj", "jTs", "MT.", ".TM", "sss", "jjj", "Mjs", "TTT"],
] as const;
/** The first run teaches one movement before each of its first gates. */
const LESSONS = ["jjj", "sss", "TTT"] as const;

export const LIVES = 3;
const PHRASES_PER_STEP = 4;
/** One for each movement the first run teaches. */
export const SHORT_RUN = 3;
/** Half of a stretch: a run after a hard one still brings something new. */
const MISSED_PER_STEP = 2;
export const STACK = 9;
export const ROOF = 3.07;
const JUMP = 10;
/** Enough to come down on the top of a stack of books from a single press; a higher one would fly over the whole stack. */
const LEAP = 12.3;
/** A press this long before a stack, in seconds, still comes down on its roof. */
const LEAP_AHEAD = 0.9;
const GRAVITY = 24;
const SLIDE = 0.85;
const CALM = 0.68;
const STREAK_FOR_LIFE = 3;

const ROCKET = 1.8;
const DASH = 2.2;
/** A press up this soon after the words appear, in seconds, is a late jump over the last obstacle, not a dash. */
const DASH_AFTER = 0.6;
/** How quickly the speed follows the pace, per second. */
const PICK_UP = 3.2;
const ITEM_CHANCE = 0.6;
/** Phrases a magnet lasts, the one it was found in included. Not seconds: half of them would pass at the gates, where there are no coins. */
const MAGNET = 2;
/** Every so many right words in a row a coin is worth one more. */
const WORTH_STEP = 3;
const MOST_WORTH = 3;
const RIGHT_COINS = 5;
/** What a wrong word or a crash takes in a run without lives: no more than a right word brings. */
const MISTAKE_COINS = 5;
export const HUNT_COINS = 30;
/** At least eight phrases follow the first stretch, one letter in each: two may be missed. */
const HUNTED = /^[a-z]{3,6}$/i;

export type ObstacleKind = "j" | "s" | "T" | "M";
/** Found on the way and used at once. */
export type ItemKind = "rocket" | "magnet" | "shield" | "heart";
export type ThingKind = ObstacleKind | ItemKind | "coin" | "letter";

const OBSTACLES: ReadonlySet<ThingKind> = new Set<ThingKind>(["j", "s", "T", "M"]);
export const isObstacle = ({ kind }: { kind: ThingKind }): boolean => OBSTACLES.has(kind);

export interface Thing {
  kind: ThingKind;
  lane: number;
  /** Where along the way it begins. */
  at: number;
  /** Above zero only for stacks. */
  length: number;
  height: number;
  /** Part of the first run's lessons: hitting it costs nothing. */
  lesson: boolean;
  passed: boolean;
  taken: boolean;
  /** Knocked over: it no longer stands in the way. */
  knocked: boolean;
  /** Jumped or slid past in time, even if only for a moment. */
  cleared: boolean;
  letter?: string;
}

/** A word met in the first stretch, gathered letter by letter in the later ones: it is recalled, and no gate is given away. */
export interface Hunt {
  word: string;
  got: number;
}

export interface Gate {
  at: number;
  /** The words appear only here, after the obstacles. */
  shownFrom: number;
  /** By lane; empty where a hint took a wrong word away. */
  words: readonly string[];
  right: string;
  part: number;
  open: boolean;
  /** The learner has chosen and does not want to wait. */
  dashed: boolean;
}

export interface PassedGate extends Gate {
  good: boolean;
  lane: number;
  phrase: RunPhrase;
}

export type RunEvent =
  | { type: "jump" | "leap" | "slide" | "land" | "roof" | "lane" | "bump" | "words" | "life" | "dash" | "smash" }
  | { type: "coin" | "hit" | "letter"; thing: Thing }
  | { type: "item"; item: ItemKind }
  /** What saved the runner; `own` when it came from the learner's bag, not from the way. */
  | { type: "saved"; by: "shield" | "life"; own: boolean }
  | { type: "word"; word: string }
  | { type: "gate"; gate: PassedGate }
  | { type: "phrase"; phrase: RunPhrase; clean: boolean; back: boolean }
  | { type: "step"; step: number }
  | { type: "end"; won: boolean };

export interface RunOptions {
  /** Slower, for whoever wants time to read. */
  calm?: boolean;
  teach?: boolean;
  /** Three phrases of the first stretch, each once: a first look at the game, not a round of it. */
  short?: boolean;
  /** Phrases finished in earlier runs, the longest ago first: the others come before them. */
  met?: readonly string[];
  /** Those of them that were missed and not right the first time since, the longest ago first. */
  missed?: readonly string[];
  /** The third mistake ends the run. Without it every run goes on to the end: whoever knows least must not meet the fewest phrases. */
  threeLives?: boolean;
  /** A spare life and a shield from the learner's bag: spent only when they save the run. */
  spare?: boolean;
  shield?: boolean;
  random?: () => number;
  on?: (event: RunEvent) => void;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

const pickOf = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)] as T;

/** An early press needs a higher leap, to be still above the roof when the stack comes. */
function leapFor(seconds: number): number {
  return seconds < 0.5 ? LEAP : Math.max(LEAP, ROOF / seconds + (GRAVITY / 2) * seconds);
}

export class Run {
  dist = 0;
  speed = 0;
  /** 0 to 2; `x` follows it from -1 to 1. */
  lane = 1;
  x = 0;
  vx = 0;
  y = 0;
  vy = 0;
  air = false;
  jumps = 0;
  /** What is underfoot: the way or the top of a stack of books. */
  ground = 0;
  slide = 0;
  /** Seconds in which nothing can be hit, right after a hit. */
  safe = 0;
  /** Without the rule of three lives there is no end to them. */
  lives: number;
  coins = 0;
  gates = 0;
  right = 0;
  best = 0;
  solved = 0;
  step = 0;
  over = false;
  /** Goes on by itself when the last life is lost. */
  spare: boolean;
  /** Takes one crash; a wrong word it does not take. */
  shield: boolean;
  /** Phrases the magnet still lasts. */
  magnet = 0;
  /** Until the words appear nothing stands in the way. */
  rocket = false;
  /** Right words in a row. With three lives a crash does not end it, unlike the streak that gives a life: it has cost a life already. */
  chain = 0;
  hunt: Hunt | null = null;
  things: Thing[] = [];
  gate: Gate | null = null;
  phrase: RunPhrase;
  /** Which gap of the phrase is asked now. */
  gapIndex = 0;
  readonly missed = new Map<string, RunPhrase>();
  /** Every phrase of this run, in the order of its stretches. */
  readonly phrases: readonly RunPhrase[];

  private readonly stretches: RunPhrase[][];
  private queue: RunPhrase[];
  private readonly returned = new Set<string>();
  private clean = true;
  private streak = 0;
  /** Coins of the finished phrases: a mistake does not reach them. */
  private banked = 0;
  private slowed = 0;
  private ownShield: boolean;
  /** On the way up to a roof: a press at the last moment must not end in the front of the stack. */
  private leaping = false;
  private wanted: "jump" | "duck" | null = null;
  private wantedFor = 0;
  private readonly calm: boolean;
  private readonly teach: boolean;
  private readonly short: boolean;
  private readonly random: () => number;
  private readonly on: (event: RunEvent) => void;

  constructor(phrases: readonly RunPhrase[], options: RunOptions = {}) {
    this.calm = options.calm ?? false;
    this.teach = options.teach ?? false;
    this.short = options.short ?? false;
    this.random = options.random ?? Math.random;
    this.on = options.on ?? (() => undefined);
    this.lives = options.threeLives ? LIVES : Number.POSITIVE_INFINITY;
    this.spare = (options.threeLives && options.spare) ?? false;
    this.shield = options.shield ?? false;
    this.ownShield = this.shield;
    const missed = new Set(options.missed);
    const turns = new Map(
      [...missed, ...(options.met ?? []).filter((id) => !missed.has(id))].map((id, turn) => [id, turn]),
    );
    const turnOf = ({ id }: RunPhrase): number => turns.get(id) ?? -1;
    const perStep = this.short ? SHORT_RUN : PHRASES_PER_STEP;
    this.stretches = STEPS.slice(0, this.short ? 1 : undefined).map((_, step) => {
      const waiting = shuffled(
        phrases.filter((phrase) => phrase.step === step),
        this.random,
      ).sort((a, b) => turnOf(a) - turnOf(b));
      const again = waiting.filter(({ id }) => missed.has(id)).slice(0, MISSED_PER_STEP);
      const others = waiting.filter((phrase) => !again.includes(phrase));
      return shuffled([...again, ...others].slice(0, perStep), this.random);
    });
    this.phrases = this.stretches.flat();
    this.queue = [...(this.stretches[0] ?? [])];
    const first = this.queue.shift();
    if (!first) throw new Error("A run needs phrases for its first stretch");
    this.phrase = first;
    this.plan(9);
  }

  get gap(): PhraseGap {
    return phraseGaps(this.phrase)[this.gapIndex] as PhraseGap;
  }

  /** What a coin is worth now: knowing the words pays more than collecting. */
  get worth(): number {
    return Math.min(MOST_WORTH, 1 + Math.floor(this.chain / WORTH_STEP));
  }

  /** Takes one wrong word off the gate; false when there is nothing to take. */
  hint(): boolean {
    const { gate } = this;
    if (this.over || !gate?.open || gate.words.includes("")) return false;
    const wrong = pickOf(
      gate.words.filter((word) => word !== gate.right),
      this.random,
    );
    gate.words = gate.words.map((word) => (word === wrong ? "" : word));
    return true;
  }

  move(by: -1 | 1): void {
    this.steer(this.lane + by);
  }

  steer(to: number): void {
    const target = Math.max(0, Math.min(2, to));
    if (target === this.lane || this.over) return;
    const side = target > this.lane ? 1 : -1;
    const next = this.lane + side;
    // Nobody can run into a stack sideways: the monster bounces off and loses nothing.
    if (this.stackBeside(next)) {
      this.vx += side * 5;
      this.on({ type: "bump" });
      return;
    }
    this.lane = next;
    this.on({ type: "lane" });
    this.steer(target);
  }

  /**
   * One press is enough for everything: a short jump over a barrier, a high one when a stack is next in the lane. A second
   * press in the air jumps once more. Before a gate there is nothing to jump over: the press is a dash to the chosen word.
   */
  jump(): void {
    const { gate } = this;
    if (gate?.open && !gate.dashed && this.dist > gate.shownFrom + this.pace * DASH_AFTER) {
      gate.dashed = true;
      this.on({ type: "dash" });
      return;
    }
    if (this.air && this.jumps < 2) {
      this.jumps = 2;
      this.vy = JUMP;
      this.on({ type: "leap" });
      return;
    }
    if (this.air) {
      this.want("jump", 0.25);
      return;
    }
    this.slide = 0;
    this.air = true;
    const seconds = this.secondsToStack();
    this.leaping = seconds !== null;
    this.vy = seconds === null ? JUMP : leapFor(seconds);
    this.jumps = this.leaping ? 2 : 1;
    this.on({ type: this.leaping ? "leap" : "jump" });
  }

  duck(): void {
    if (this.air) {
      this.vy = Math.min(this.vy, -13);
      this.want("duck", 0.4);
      return;
    }
    this.slide = SLIDE;
    this.on({ type: "slide" });
  }

  tick(dt: number): void {
    if (this.over) return;
    this.speed += (this.pace * this.haste - this.speed) * Math.min(1, dt * PICK_UP);
    this.dist += this.speed * dt;
    this.slowed -= dt;
    this.safe -= dt;
    this.wantedFor -= dt;
    this.slide = Math.max(0, this.slide - dt);
    this.vx += ((this.lane - 1 - this.x) * 230 - this.vx * 27) * dt;
    this.x += this.vx * dt;
    this.fall(dt);
    for (const thing of this.things) {
      this.meet(thing);
      if (this.over) return;
    }
    this.things = this.things.filter((thing) => thing.at + thing.length > this.dist - 8);
    const { gate } = this;
    if (!gate) return;
    if (!gate.open && this.dist > gate.shownFrom) {
      gate.open = true;
      this.rocket = false;
      this.on({ type: "words" });
    }
    if (this.dist > gate.at) this.pass(gate);
  }

  private get stretch(): (typeof STEPS)[number] {
    return STEPS[this.step] as (typeof STEPS)[number];
  }

  private get pace(): number {
    return this.stretch.speed * (this.calm ? CALM : 1);
  }

  /** The rocket slows down before the words appear, or it would take away from the time to choose. */
  private get haste(): number {
    const { gate } = this;
    if (gate?.dashed) return DASH;
    if (this.rocket && gate && this.dist < gate.shownFrom - this.pace * 1.3) return ROCKET;
    return this.slowed > 0 ? 0.6 : 1;
  }

  /** A press just before landing is kept and done on the ground. */
  private want(what: "jump" | "duck", seconds: number): void {
    this.wanted = what;
    this.wantedFor = seconds;
  }

  /** From a roof the short jump already reaches the next one. */
  private secondsToStack(): number | null {
    if (this.ground > 0) return null;
    const next = this.things
      .filter((thing) => isObstacle(thing) && !thing.knocked && thing.lane === this.lane && thing.at > this.dist - 0.45)
      .sort((a, b) => a.at - b.at)[0];
    const seconds = next && next.length > 0 ? (next.at - this.dist) / this.speed : LEAP_AHEAD;
    return seconds < LEAP_AHEAD ? seconds : null;
  }

  private stackBeside(lane: number): boolean {
    return (
      !this.rocket &&
      this.y < ROOF - 0.6 &&
      this.things.some(
        ({ length, knocked, lane: its, at }) =>
          length > 0 && !knocked && its === lane && this.dist > at - 0.6 && this.dist < at + length + 0.3,
      )
    );
  }

  private floor(): number {
    const onRoof =
      this.y > ROOF - 0.6 &&
      this.things.some(
        ({ length, knocked, lane, at }) =>
          length > 0 &&
          !knocked &&
          this.dist > at - 0.45 &&
          this.dist < at + length + 0.2 &&
          Math.abs(this.x - (lane - 1)) < 0.62,
      );
    return onRoof ? ROOF : 0;
  }

  private fall(dt: number): void {
    const floor = this.floor();
    if (!this.air && this.y > floor) {
      this.air = true;
      this.jumps = 1;
      this.vy = 0;
    }
    this.ground = floor;
    if (!this.air) return;
    this.y += this.vy * dt;
    this.vy -= GRAVITY * dt;
    if (this.vy > 0 || this.y > floor) return;
    this.y = floor;
    this.vy = 0;
    this.air = false;
    this.on({ type: floor > 0 ? "roof" : "land" });
    if (this.wantedFor > 0 && this.wanted) this[this.wanted]();
    this.wantedFor = 0;
  }

  private meet(thing: Thing): void {
    const { kind, at, length } = thing;
    if (thing.passed || thing.knocked || this.dist < at - 0.45) return;
    if (this.dist > at + length + (kind === "j" || kind === "s" ? 1.6 : 0.45)) {
      thing.passed = true;
      return;
    }
    const drawn = (this.magnet > 0 || this.rocket) && (kind === "coin" || kind === "letter");
    if (!drawn && Math.abs(this.x - (thing.lane - 1)) > 0.56) return;
    if (!isObstacle(thing)) {
      if (drawn || Math.abs(this.y + 0.7 - thing.height) < 1) this.take(thing);
      return;
    }
    if (length > 0 && (this.y > ROOF - 0.6 || (this.leaping && this.vy > 0))) return;
    if (this.rocket) {
      thing.knocked = true;
      this.on({ type: "smash" });
      return;
    }
    // Early and late presses are forgiven: one moment in the air, or sliding, near the barrier is enough.
    if (kind === "j" ? this.y > 0.3 : kind === "s" && this.slide > 0) thing.cleared = true;
    if (thing.cleared || (length === 0 && this.dist < at + 0.4) || this.safe > 0) return;
    this.crash(thing);
  }

  private take(thing: Thing): void {
    const { kind } = thing;
    thing.passed = true;
    thing.taken = true;
    if (kind === "coin") {
      this.coins += this.worth;
      this.on({ type: "coin", thing });
    } else if (kind === "letter") this.takeLetter(thing);
    else {
      if (kind === "rocket") this.rocket = true;
      else if (kind === "magnet") this.magnet = MAGNET;
      else if (kind === "shield") this.shield = true;
      else if (kind === "heart") this.lives = Math.min(LIVES, this.lives + 1);
      else return;
      this.on({ type: "item", item: kind });
    }
  }

  private takeLetter(thing: Thing): void {
    const { hunt } = this;
    if (!hunt) return;
    hunt.got += 1;
    this.on({ type: "letter", thing });
    if (hunt.got < hunt.word.length) return;
    this.coins += HUNT_COINS;
    this.on({ type: "word", word: hunt.word });
  }

  /** The price of a wrong word or a crash. */
  private pay(): void {
    if (this.lives === Number.POSITIVE_INFINITY) {
      this.coins = Math.max(this.banked, this.coins - MISTAKE_COINS);
      this.chain = 0;
      return;
    }
    this.lives -= 1;
    if (this.lives > 0 || !this.spare) return;
    this.spare = false;
    this.lives = 1;
    this.on({ type: "saved", by: "life", own: true });
  }

  private crash(thing: Thing): void {
    thing.knocked = true;
    if (this.shield && !thing.lesson) {
      this.shield = false;
      this.safe = 1.5;
      this.on({ type: "saved", by: "shield", own: this.ownShield });
      this.ownShield = false;
      return;
    }
    if (!thing.lesson) this.pay();
    this.streak = 0;
    this.safe = 1.5;
    this.slowed = 0.9;
    this.on({ type: "hit", thing });
    if (this.lives <= 0) this.end();
  }

  /** Obstacles first, then an empty stretch before the gate: nobody can read and dodge at once. */
  private plan(lead: number): void {
    const { pace, stretch } = this;
    const lesson = this.teach && this.gates < LESSONS.length;
    const rows = lesson
      ? [LESSONS[this.gates] as string]
      : Array.from({ length: stretch.rows }, () => pickOf<string>(ROWS[this.step] ?? ROWS[0], this.random));
    if (!lesson && this.gates > 0 && this.random() < ITEM_CHANCE)
      this.put(pickOf(this.offers(), this.random), Math.floor(this.random() * 3), this.dist + lead / 2, { height: 1 });
    const letter = this.hunt?.word[this.hunt.got];
    let at = this.dist + lead;
    rows.forEach((row, i) => {
      at += this.lay(row, at, lesson, i === rows.length - 1 ? letter : undefined) + pace * stretch.gap;
    });
    this.gate = this.gateFrom(at - pace * stretch.gap * 0.75);
  }

  /** Only what is of use now. The first stretch has a single row before a gate: too little for a rocket. */
  private offers(): ItemKind[] {
    const items: ItemKind[] = [];
    if (this.step > 0) items.push("rocket");
    if (this.magnet === 0) items.push("magnet");
    if (!this.shield) items.push("shield");
    if (this.lives === 1) items.push("heart");
    return items.length > 0 ? items : ["magnet"];
  }

  private put(kind: ThingKind, lane: number, at: number, more: Partial<Thing> = {}): void {
    this.things.push({
      kind,
      lane,
      at,
      length: 0,
      height: 0,
      lesson: false,
      passed: false,
      taken: false,
      knocked: false,
      cleared: false,
      ...more,
    });
  }

  /** Returns how long the row is. The letter of the hunted word takes the place of one coin. */
  private lay(row: string, at: number, lesson: boolean, letter?: string): number {
    const kinds = [...row];
    const free = kinds.findIndex((kind) => kind === "." || kind === "j" || kind === "s");
    const prize = (lane: number, start: number, height: number, isLetter: boolean): void =>
      isLetter && letter
        ? this.put("letter", lane, start, { height, letter })
        : this.put("coin", lane, start, { height });
    kinds.forEach((kind, lane) => {
      if (kind === "j" || kind === "s") this.put(kind, lane, at, { lesson });
      if (kind !== "T" && kind !== "M") return;
      this.put(kind, lane, at, { length: STACK, lesson });
      // The prize for getting on the roof.
      if (kind === "T")
        for (let i = 0; i < 4; i += 1)
          prize(lane, at + 1.6 + i * 1.8, ROOF + 0.75, free < 0 && lane === this.lane && i === 1);
    });
    if (free >= 0)
      for (let i = 0; i < 5; i += 1) {
        const from = i * 1.7 - 3.4;
        const height = kinds[free] === "j" ? Math.max(0.6, 2.3 - from * from * 0.13) : kinds[free] === "s" ? 0.5 : 0.75;
        prize(free, at + from, height, i === 2);
      }
    return kinds.some((kind) => kind === "T" || kind === "M") ? STACK : 0;
  }

  private gateFrom(shownFrom: number): Gate {
    // What is left of a dash fades in the first metres: they come on top of the time to choose.
    const fading = Math.max(0, this.speed - this.pace) / PICK_UP;
    const at = shownFrom + this.pace * (this.calm ? CHOOSE.calm : CHOOSE.usual) + fading;
    const { part, words } = this.gap;
    return { at, shownFrom, words: shuffled(words, this.random), right: words[0], part, open: false, dashed: false };
  }

  private pass(gate: Gate): void {
    const { phrase } = this;
    const good = gate.words[this.lane] === gate.right;
    this.gates += 1;
    this.gate = null;
    if (good) {
      this.right += 1;
      this.streak += 1;
      this.chain += 1;
      this.best = Math.max(this.best, this.chain);
      this.coins += RIGHT_COINS * this.worth * (gate.dashed ? 2 : 1);
    } else {
      this.pay();
      this.streak = 0;
      this.chain = 0;
      this.slowed = 1;
      this.safe = 1;
      this.clean = false;
      this.missed.set(phrase.id, phrase);
    }
    this.gapIndex += 1;
    this.on({ type: "gate", gate: { ...gate, good, lane: this.lane, phrase } });
    if (this.gapIndex >= phraseGaps(phrase).length) this.finishPhrase(good);
    else if (this.lives <= 0) this.end();
    // The second word of a phrase comes with no obstacles before it, so the thought is not broken.
    else this.gate = this.gateFrom(this.dist + this.pace * (good ? 0.35 : 0.9));
  }

  private finishPhrase(good: boolean): void {
    const { phrase, clean } = this;
    // A missed phrase comes back once, two phrases later.
    const back = !this.short && !clean && !this.returned.has(phrase.id) && this.lives > 0;
    if (back) {
      this.returned.add(phrase.id);
      this.queue.splice(Math.min(2, this.queue.length), 0, phrase);
    } else this.solved += 1;
    this.gapIndex = 0;
    this.clean = true;
    this.banked = this.coins;
    this.magnet = Math.max(0, this.magnet - 1);
    this.on({ type: "phrase", phrase, clean, back });
    if (this.lives <= 0) {
      this.end();
      return;
    }
    if (good && this.lives < LIVES && this.streak >= STREAK_FOR_LIFE) {
      this.lives += 1;
      this.streak = 0;
      this.on({ type: "life" });
    }
    if (this.queue.length === 0 && this.step < this.stretches.length - 1) {
      if (this.step === 0) this.hunt = this.huntFor();
      this.step += 1;
      this.queue = [...(this.stretches[this.step] ?? [])];
      this.on({ type: "step", step: this.step });
    }
    const next = this.queue.shift();
    if (!next) {
      this.end();
      return;
    }
    this.phrase = next;
    this.plan(this.speed * 1.9);
  }

  /** A word that was missed comes first: gathering it is one more look at it. */
  private huntFor(): Hunt | null {
    const wordsOf = (phrases: readonly RunPhrase[]): string[] =>
      phrases.flatMap((phrase) => phraseGaps(phrase).map(({ words }) => words[0])).filter((word) => HUNTED.test(word));
    const missed = wordsOf([...this.missed.values()]);
    const words = missed.length > 0 ? missed : wordsOf(this.stretches[0] ?? []);
    return words.length > 0 ? { word: pickOf(words, this.random).toLowerCase(), got: 0 } : null;
  }

  private end(): void {
    this.over = true;
    this.on({ type: "end", won: this.lives > 0 });
  }
}
