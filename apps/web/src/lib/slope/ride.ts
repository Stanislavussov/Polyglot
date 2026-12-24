import { type KidsKnowledge as Knowledge, toRepeat } from "../kids-memory";
import type { WordPair } from "./pairs";

/**
 * The rules of the slope, without a picture: tests ride whole slopes of it. Across, the slope goes from -1 to 1; down, the
 * same unit is used. Times are seconds.
 */

/** From the words to their gate. It never shrinks as the ride gets faster: the slope teaches words, not reactions. */
const CHOOSE = { usual: 6.5, calm: 11 };
/** How long the whole pair stays to be read after its gate, before the next question. */
const READ = { met: 2.6, right: 2.2, wrong: 4 };
const SPEED = { start: 0.8, step: 0.12, most: 1.5, calm: 0.55 };
const AFTER_CRASH = 0.3;
const SIDEWAYS = 2.4;
const HIT = 0.15;
const SAFE = 1.2;
export const TRICK = 0.85;
/** Trees keep away from a gate, so a word is never lost to one. */
const CLEAR = 1;
const TREE_EVERY = 0.85;
/** How far ahead trees are put: more than any screen shows. */
const SIGHT = 6;
/** Other questions before a pair comes back. */
const COMES_BACK_AFTER = 2;
const MOST_RETURNS = 2;

const PAIRS_PER_RIDE = 6;
const NEW_PER_RIDE = 6;

export type Random = () => number;
/** `meet` shows the answer; `ask` does not. */
export type QuestionKind = "meet" | "ask";
interface Question {
  pair: WordPair;
  kind: QuestionKind;
  returns: number;
}
export interface Gate extends Question {
  /** Where down the slope it stands. */
  at: number;
  /** In the order of the columns, left to right. */
  words: readonly string[];
  /** The column ridden through; null until then. */
  passed: number | null;
  good: boolean;
}
export interface Tree {
  x: number;
  at: number;
  size: number;
  hit: boolean;
}
export type RideEvent =
  | { type: "question"; gate: Gate }
  | { type: "gate"; gate: Gate; back: boolean }
  | { type: "crash" }
  | { type: "end" };

export interface RideOptions {
  calm?: boolean;
  /** Pairs already met on an earlier ride: they are asked at once. */
  known?: ReadonlySet<string>;
  random?: Random;
  on?: (event: RideEvent) => void;
}

export const columnOf = (x: number): number => Math.min(2, Math.max(0, Math.floor((x + 1) * 1.5)));
export const middleOf = (column: number): number => (column - 1) * (2 / 3);

function shuffled<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/** What waits to be repeated first, then new pairs, then what was met but is not due yet. */
export function choosePairs(all: readonly WordPair[], knowledge: Knowledge, day: number, random: Random): WordPair[] {
  const byId = new Map(all.map((pair) => [pair.id, pair]));
  const due = toRepeat(knowledge, day).flatMap((id) => byId.get(id) ?? []);
  const fresh = shuffled(
    all.filter(({ id }) => !knowledge[id]),
    random,
  ).slice(0, NEW_PER_RIDE);
  const early = all
    .filter(({ id }) => (knowledge[id]?.due ?? 0) > day)
    .sort((a, b) => (knowledge[a.id]?.due ?? 0) - (knowledge[b.id]?.due ?? 0));
  return shuffled([...due, ...fresh, ...early].slice(0, PAIRS_PER_RIDE), random);
}

export class Ride {
  x = 0;
  vx = 0;
  dist = 0;
  speed: number;
  gate: Gate | null = null;
  trees: Tree[] = [];
  /** Seconds of the trick left: a right word lifts the hero over everything. */
  trick = 0;
  safe = 0;
  over = false;
  done = 0;
  streak = 0;
  best = 0;
  /** Every pair asked, and whether its first answer was right. */
  readonly played = new Map<string, boolean>();
  readonly missed = new Map<string, WordPair>();
  readonly total: number;

  private readonly queue: Question[];
  private readonly random: Random;
  private readonly calm: boolean;
  private readonly on: (event: RideEvent) => void;
  private pace: number;
  private target = 0;
  private push = 0;
  private rest = 1.2;
  private lastTree = 1.5;

  constructor(
    pairs: readonly WordPair[],
    { calm = false, known = new Set(), random = Math.random, on }: RideOptions = {},
  ) {
    this.calm = calm;
    this.random = random;
    this.on = on ?? (() => undefined);
    this.total = pairs.length;
    this.pace = calm ? SPEED.calm : SPEED.start;
    this.speed = this.pace;
    this.queue = pairs.map((pair) => ({ pair, kind: known.has(pair.id) ? "ask" : "meet", returns: 0 }));
  }

  /** A question is open: its words are to be chosen from. */
  get asking(): boolean {
    return this.gate !== null && this.gate.passed === null;
  }

  /** Towards a place on the slope: where the finger is, or the middle of a chosen column. */
  steer(x: number): void {
    this.push = 0;
    this.target = Math.max(-0.93, Math.min(0.93, x));
  }

  /** While a key is held: -1 to the left, 1 to the right, 0 when it is let go. */
  hold(way: -1 | 0 | 1): void {
    this.push = way;
    if (way === 0) this.target = this.x;
  }

  tick(dt: number): void {
    if (this.over) return;
    this.move(dt);
    this.crash();
    this.plant();
    const { gate } = this;
    if (gate?.passed === null) {
      if (this.dist >= gate.at) this.pass(gate);
      return;
    }
    this.rest -= dt;
    if (this.rest <= 0) this.ask();
  }

  private move(dt: number): void {
    if (this.push !== 0) this.target = Math.max(-0.93, Math.min(0.93, this.x + this.push * 0.35));
    const wanted = Math.max(-SIDEWAYS, Math.min(SIDEWAYS, (this.target - this.x) * 7));
    this.vx += (wanted - this.vx) * Math.min(1, dt * 14);
    this.x = Math.max(-0.95, Math.min(0.95, this.x + this.vx * dt));
    this.speed += (this.pace - this.speed) * Math.min(1, dt * 1.6);
    this.dist += this.speed * dt;
    this.trick = Math.max(0, this.trick - dt);
    this.safe = Math.max(0, this.safe - dt);
  }

  private crash(): void {
    if (this.trick > 0 || this.safe > 0) return;
    const tree = this.trees.find(({ x, at, hit }) => !hit && Math.hypot(x - this.x, at - this.dist) < HIT);
    if (!tree) return;
    tree.hit = true;
    this.speed *= AFTER_CRASH;
    this.safe = SAFE;
    this.on({ type: "crash" });
  }

  private plant(): void {
    this.trees = this.trees.filter(({ at }) => at > this.dist - SIGHT);
    if (this.calm) return;
    while (this.lastTree < this.dist + SIGHT) {
      this.lastTree += TREE_EVERY * (0.8 + this.random() * 0.6);
      this.trees.push({
        x: this.random() * 1.8 - 0.9,
        at: this.lastTree,
        size: 0.85 + this.random() * 0.4,
        hit: false,
      });
    }
  }

  private ask(): void {
    const next = this.queue.shift();
    if (!next) {
      this.over = true;
      this.on({ type: "end" });
      return;
    }
    // The gate stands where the hero will be after the promised time, however slow a crash has just made the start.
    this.speed = this.pace;
    const at = this.dist + this.pace * (this.calm ? CHOOSE.calm : CHOOSE.usual);
    this.trees = this.trees.filter((tree) => Math.abs(tree.at - at) > CLEAR);
    this.gate = { ...next, at, words: shuffled(next.pair.words, this.random), passed: null, good: false };
    this.on({ type: "question", gate: this.gate });
  }

  private pass(gate: Gate): void {
    const { pair, kind, returns } = gate;
    gate.passed = columnOf(this.x);
    gate.good = gate.words[gate.passed] === pair.words[0];
    let back = false;
    if (kind === "meet") {
      this.later({ pair, kind: "ask", returns });
      this.rest = READ.met;
    } else {
      if (!this.played.has(pair.id)) this.played.set(pair.id, gate.good);
      back = !gate.good && returns < MOST_RETURNS;
      if (back) this.later({ pair, kind: "ask", returns: returns + 1 });
      else this.done += 1;
      this.rest = gate.good ? READ.right : READ.wrong;
      this.count(gate);
    }
    if (gate.good) this.trick = TRICK;
    this.on({ type: "gate", gate, back });
  }

  private count({ good, pair }: Gate): void {
    this.streak = good ? this.streak + 1 : 0;
    this.best = Math.max(this.best, this.streak);
    if (!good) this.missed.set(pair.id, pair);
    if (!this.calm) this.pace = Math.min(SPEED.most, SPEED.start + this.streak * SPEED.step);
  }

  private later(question: Question): void {
    this.queue.splice(Math.min(COMES_BACK_AFTER, this.queue.length), 0, question);
  }
}
