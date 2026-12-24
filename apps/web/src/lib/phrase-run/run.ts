import { type PhraseGap, phraseGaps, type RunPhrase } from "./phrases";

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

/** Every run opens with this many seconds of nothing but running: no obstacles, no phrase (owner, 2026-12-24). */
const WARM_UP = 4;
/** Metres from the end of the warm-up to the first row. */
const FIRST_ROW = 9;

/** One character per lane: j is jumped over, s slid under, T a standing train, M one that comes closer, a dot is free. */
const ROWS = [
  ["j..", ".j.", "..j", "T..", "..T", ".T.", "jj.", ".jj"],
  ["jjj", "sss", "T.T", "TT.", ".TT", "TjT", "Ts.", ".sT", "jTj"],
  ["M.T", "T.M", "TsT", "MjM", "sTj", "jTs", "MT.", ".TM", "sss", "jjj", "Mjs", "TTT"],
] as const;
/** The first run teaches one movement before each of its first gates. */
const LESSONS = ["jjj", "sss", "TTT"] as const;

export const LIVES = 3;
const PHRASES_PER_STEP = 4;
export const TRAIN = 9;
export const ROOF = 3.07;
const JUMP = 10;
/** Enough to come down on the roof of a train from a single press; a higher one would fly over the whole train. */
const LEAP = 12.3;
/** A press this long before a train, in seconds, still comes down on its roof. */
const LEAP_AHEAD = 0.9;
const GRAVITY = 24;
const SLIDE = 0.85;
const CALM = 0.68;
const STREAK_FOR_LIFE = 3;

export type ThingKind = "j" | "s" | "T" | "M" | "coin";

export interface Thing {
  kind: ThingKind;
  lane: number;
  /** Where along the way it begins. */
  at: number;
  /** Above zero only for trains. */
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
}

export interface Gate {
  at: number;
  /** The words appear only here, after the obstacles. */
  shownFrom: number;
  words: readonly string[];
  right: string;
  part: number;
  open: boolean;
}

export interface PassedGate extends Gate {
  good: boolean;
  lane: number;
  phrase: RunPhrase;
}

export type RunEvent =
  | { type: "jump" | "leap" | "slide" | "land" | "roof" | "lane" | "bump" | "words" | "life" }
  | { type: "coin" | "hit"; thing: Thing }
  | { type: "gate"; gate: PassedGate }
  | { type: "phrase"; phrase: RunPhrase; clean: boolean; back: boolean }
  | { type: "step"; step: number }
  | { type: "end"; won: boolean };

export interface RunOptions {
  /** Slower, for whoever wants time to read. */
  calm?: boolean;
  teach?: boolean;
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

/** An early press needs a higher leap, to be still above the roof when the train comes. */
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
  /** What is underfoot: the rails or the roof of a train. */
  ground = 0;
  slide = 0;
  /** Seconds in which nothing can be hit, right after a hit. */
  safe = 0;
  lives = LIVES;
  coins = 0;
  gates = 0;
  right = 0;
  best = 0;
  solved = 0;
  step = 0;
  over = false;
  things: Thing[] = [];
  gate: Gate | null = null;
  phrase: RunPhrase;
  /** Which gap of the phrase is asked now. */
  gapIndex = 0;
  readonly missed = new Map<string, RunPhrase>();
  /** Every phrase of this run, in the order of its stretches. */
  readonly phrases: readonly RunPhrase[];

  /** Where the warm-up ends and the game begins. */
  private readonly begins: number;
  private readonly stretches: RunPhrase[][];
  private queue: RunPhrase[];
  private readonly returned = new Set<string>();
  private clean = true;
  private streak = 0;
  private slowed = 0;
  /** On the way up to a roof: a press at the last moment must not end in the front of the train. */
  private leaping = false;
  private wanted: "jump" | "duck" | null = null;
  private wantedFor = 0;
  private readonly calm: boolean;
  private readonly teach: boolean;
  private readonly random: () => number;
  private readonly on: (event: RunEvent) => void;

  constructor(phrases: readonly RunPhrase[], options: RunOptions = {}) {
    this.calm = options.calm ?? false;
    this.teach = options.teach ?? false;
    this.random = options.random ?? Math.random;
    this.on = options.on ?? (() => undefined);
    this.stretches = STEPS.map((_, step) =>
      shuffled(
        phrases.filter((phrase) => phrase.step === step),
        this.random,
      ).slice(0, PHRASES_PER_STEP),
    );
    this.phrases = this.stretches.flat();
    this.queue = [...(this.stretches[0] ?? [])];
    const first = this.queue.shift();
    if (!first) throw new Error("A run needs phrases for its first stretch");
    this.phrase = first;
    this.begins = this.pace * WARM_UP;
    this.plan(this.begins + FIRST_ROW);
  }

  get warmingUp(): boolean {
    return this.dist < this.begins;
  }

  get gap(): PhraseGap {
    return phraseGaps(this.phrase)[this.gapIndex] as PhraseGap;
  }

  move(by: -1 | 1): void {
    this.steer(this.lane + by);
  }

  steer(to: number): void {
    const target = Math.max(0, Math.min(2, to));
    if (target === this.lane || this.over) return;
    const side = target > this.lane ? 1 : -1;
    const next = this.lane + side;
    // Nobody can run into a train sideways: the monster bounces off and loses nothing.
    if (this.trainBeside(next)) {
      this.vx += side * 5;
      this.on({ type: "bump" });
      return;
    }
    this.lane = next;
    this.on({ type: "lane" });
    this.steer(target);
  }

  /** One press is enough for everything: a short jump over a barrier, a high one when a train is next in the lane. A second press in the air jumps once more. */
  jump(): void {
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
    const seconds = this.secondsToTrain();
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
    this.speed += (this.pace * (this.slowed > 0 ? 0.6 : 1) - this.speed) * Math.min(1, dt * 3.2);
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

  /** A press just before landing is kept and done on the ground. */
  private want(what: "jump" | "duck", seconds: number): void {
    this.wanted = what;
    this.wantedFor = seconds;
  }

  /** From a roof the short jump already reaches the next one. */
  private secondsToTrain(): number | null {
    if (this.ground > 0) return null;
    const next = this.things
      .filter(
        ({ kind, knocked, lane, at }) => kind !== "coin" && !knocked && lane === this.lane && at > this.dist - 0.45,
      )
      .sort((a, b) => a.at - b.at)[0];
    const seconds = next && next.length > 0 ? (next.at - this.dist) / this.speed : LEAP_AHEAD;
    return seconds < LEAP_AHEAD ? seconds : null;
  }

  private trainBeside(lane: number): boolean {
    return (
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
    if (Math.abs(this.x - (thing.lane - 1)) > 0.56) return;
    if (kind === "coin") {
      if (Math.abs(this.y + 0.7 - thing.height) >= 1) return;
      thing.passed = true;
      thing.taken = true;
      this.coins += 1;
      this.on({ type: "coin", thing });
      return;
    }
    if (length > 0 && (this.y > ROOF - 0.6 || (this.leaping && this.vy > 0))) return;
    // Early and late presses are forgiven: one moment in the air, or sliding, near the barrier is enough.
    if (kind === "j" ? this.y > 0.3 : kind === "s" && this.slide > 0) thing.cleared = true;
    if (thing.cleared || (length === 0 && this.dist < at + 0.4) || this.safe > 0) return;
    this.crash(thing);
  }

  private crash(thing: Thing): void {
    thing.knocked = true;
    if (!thing.lesson) this.lives -= 1;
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
    let at = this.dist + lead;
    for (const row of rows) at += this.lay(row, at, lesson) + pace * stretch.gap;
    this.gate = this.gateFrom(at - pace * stretch.gap * 0.75);
  }

  /** Returns how long the row is. */
  private lay(row: string, at: number, lesson: boolean): number {
    const kinds = [...row];
    const thing = (kind: ThingKind, lane: number, start: number, more: Partial<Thing> = {}): void => {
      this.things.push({
        kind,
        lane,
        at: start,
        length: 0,
        height: 0,
        lesson,
        passed: false,
        taken: false,
        knocked: false,
        cleared: false,
        ...more,
      });
    };
    kinds.forEach((kind, lane) => {
      if (kind === "j" || kind === "s") thing(kind, lane, at);
      if (kind !== "T" && kind !== "M") return;
      thing(kind, lane, at, { length: TRAIN });
      // The prize for getting on the roof.
      if (kind === "T") for (let i = 0; i < 4; i += 1) thing("coin", lane, at + 1.6 + i * 1.8, { height: ROOF + 0.75 });
    });
    const free = kinds.findIndex((kind) => kind === "." || kind === "j" || kind === "s");
    if (free >= 0)
      for (let i = 0; i < 5; i += 1) {
        const from = i * 1.7 - 3.4;
        const height = kinds[free] === "j" ? Math.max(0.6, 2.3 - from * from * 0.13) : kinds[free] === "s" ? 0.5 : 0.75;
        thing("coin", free, at + from, { height });
      }
    return kinds.some((kind) => kind === "T" || kind === "M") ? TRAIN : 0;
  }

  private gateFrom(shownFrom: number): Gate {
    const at = shownFrom + this.pace * (this.calm ? CHOOSE.calm : CHOOSE.usual);
    const { part, words } = this.gap;
    return { at, shownFrom, words: shuffled(words, this.random), right: words[0], part, open: false };
  }

  private pass(gate: Gate): void {
    const { phrase } = this;
    const good = gate.words[this.lane] === gate.right;
    this.gates += 1;
    this.gate = null;
    if (good) {
      this.right += 1;
      this.streak += 1;
      this.best = Math.max(this.best, this.streak);
    } else {
      this.lives -= 1;
      this.streak = 0;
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
    const back = !clean && !this.returned.has(phrase.id) && this.lives > 0;
    if (back) {
      this.returned.add(phrase.id);
      this.queue.splice(Math.min(2, this.queue.length), 0, phrase);
    } else this.solved += 1;
    this.gapIndex = 0;
    this.clean = true;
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
    if (this.queue.length === 0 && this.step < STEPS.length - 1) {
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

  private end(): void {
    this.over = true;
    this.on({ type: "end", won: this.lives > 0 });
  }
}
