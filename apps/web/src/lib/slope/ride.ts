import { headOf, type WordPair } from "@polyglot/core/slope-pairs";
import { type KidsKnowledge as Knowledge, toRepeat } from "../kids-memory";

/**
 * The rules of the ride, without a picture: tests ride whole ones. The skier holds one word and slides on by itself;
 * lanterns with other words come towards it, and a jump catches one. Lengths are about the skier's height, times seconds.
 */

/** From the moment a word shows to the moment it is reached. It never shrinks as the ride gets faster: it trains words, not reactions. */
const CHOOSE = { usual: 4, calm: 7 };
/** Between a word and the next one: the answer and its example are read then. */
const BREATH = { usual: 2, calm: 3.5 };
/** Time to take in a new word to hold. */
const NEW_HEAD = 2.6;
const PACE = { start: 2.3, step: 0.14, most: 3.6, calm: 1.6 };
const GRAVITY = 9;
const HOP = 3.3;
/** The skier takes off this long before the word it has decided to catch. */
const LEAP = 0.6;
/** How high the feet are when the hands reach a lantern. */
const CATCH = 1.1;
/** Decided at the last instant, it is grabbed from below: a higher jump would leave the screen. */
const STRONGEST = 6;

const PARTNERS_PER_FAMILY = 3;
const STRANGERS_PER_FAMILY = 2;
/** A family of one asks for three words, a full one for five: two of each, or three full ones, make about the same ride. */
const ASKED_PER_RIDE = 16;
/** Words with a partner or two in the ride. More of them, and the skier would change the word all the time and catch little. */
const SMALL_FAMILIES_PER_RIDE = 2;
/** Other words before a mistaken one comes back; it does so once. */
const COMES_BACK_AFTER = 2;

export type Random = () => number;

/** `meet` says that the word belongs here; `ask` does not. */
export type FlightKind = "meet" | "ask";
interface Flight {
  pair: WordPair;
  kind: FlightKind;
  /** It goes with the word being held. */
  fits: boolean;
  again: boolean;
}
export interface Word extends Flight {
  /** Where on the way it hangs. */
  at: number;
  /** The learner decided to catch it. */
  wanted: boolean;
}
export type Outcome = "caught" | "passed" | "missed" | "wrong";
export interface Answer {
  pair: WordPair;
  kind: FlightKind;
  outcome: Outcome;
}
export interface Family {
  head: string;
  partners: readonly WordPair[];
  strangers: readonly WordPair[];
}
export type RideEvent =
  | { type: "head" }
  | { type: "word" }
  | { type: "answer"; answer: Answer; lost: number }
  | { type: "jump" }
  | { type: "land" }
  | { type: "end" };

export interface RideOptions {
  calm?: boolean;
  /** Pairs already met on an earlier ride: they are asked at once. */
  known?: ReadonlySet<string>;
  random?: Random;
  on?: (event: RideEvent) => void;
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/** The snow's height at a place. It falls away for ever, over long and short hills. */
export const ground = (x: number): number => -0.2 * x + 0.42 * Math.sin(x * 0.55) + 0.16 * Math.sin(x * 1.27 + 1);
export const steepness = (x: number): number => -0.2 + 0.231 * Math.cos(x * 0.55) + 0.2032 * Math.cos(x * 1.27 + 1);
/** Faster downhill, slower uphill. It depends on the place alone, so where the skier will be is known beforehand. */
const swiftness = (x: number): number => Math.min(1.35, Math.max(0.7, 0.85 - steepness(x) * 0.8));

export function familiesOf(all: readonly WordPair[]): Family[] {
  const heads = [...new Set(all.map(headOf))];
  return heads
    .map((head) => ({
      head,
      partners: all.filter((pair) => headOf(pair) === head),
      // Only words marked as not going with it: "turn up" and "look up" exist too, a guess would teach nonsense.
      strangers: all.filter(({ words }) => words.slice(1).includes(head)),
    }))
    .filter(({ strangers }) => strangers.length > 0);
}

/** What waits to be repeated first, then new pairs, then what was met longest ago: `knowledge` is in that order. */
export function chooseFamilies(
  all: readonly WordPair[],
  knowledge: Knowledge,
  day: number,
  random: Random,
): readonly Family[] {
  const due = toRepeat(knowledge, day);
  const met = Object.keys(knowledge);
  const rank = ({ id }: WordPair): number => {
    const place = due.indexOf(id);
    return place >= 0 ? place - due.length : met.indexOf(id) + 1;
  };
  const best = (pairs: readonly WordPair[]) => shuffled(pairs, random).sort((a, b) => rank(a) - rank(b));
  const ranked = shuffled(familiesOf(all), random)
    .map(({ head, partners, strangers }) => ({
      head,
      partners: best(partners).slice(0, PARTNERS_PER_FAMILY),
      strangers: shuffled(strangers, random).slice(0, STRANGERS_PER_FAMILY),
    }))
    // Among equally new ones the small go first, or full families would leave them no room until everything else is met.
    .sort((a, b) => rank(a.partners[0]) - rank(b.partners[0]) || a.partners.length - b.partners.length);
  const chosen: Family[] = [];
  let room = ASKED_PER_RIDE;
  let small = SMALL_FAMILIES_PER_RIDE;
  for (const family of ranked) {
    const size = family.partners.length + family.strangers.length;
    const isSmall = family.partners.length < PARTNERS_PER_FAMILY;
    if (size > room || (isSmall && small === 0)) continue;
    chosen.push(family);
    room -= size;
    if (isSmall) small -= 1;
  }
  return shuffled(chosen, random);
}

export class Ride {
  dist = 0;
  y = ground(0);
  vy = 0;
  air = false;
  over = false;
  head = "";
  word: Word | null = null;
  /** The last answer: read while the next word is on its way. */
  answer: Answer | null = null;
  /** Caught in a row, a new head included: the lanterns behind the skier. */
  tail: WordPair[] = [];
  best = 0;
  done = 0;
  readonly total: number;
  /** Words asked about, and those answered right the first time: caught or, just as well, let go by. */
  asked = 0;
  right = 0;
  /** What to remember: partners by their first answer, and strangers taken for one. Letting a stranger go by proves little. */
  readonly played = new Map<string, boolean>();
  readonly missed = new Map<string, WordPair>();

  private readonly plan: { head: string; flights: Flight[] }[];
  private readonly calm: boolean;
  private readonly on: (event: RideEvent) => void;
  private pace: number;
  private speed: number;
  private rest = 0;

  constructor(families: readonly Family[], options: RideOptions = {}) {
    const { calm = false, known = new Set<string>(), random = Math.random, on = () => undefined } = options;
    this.calm = calm;
    this.on = on;
    this.pace = calm ? PACE.calm : PACE.start;
    this.speed = this.pace;
    this.plan = families.map(({ head, partners, strangers }) => {
      const flight = (pair: WordPair, kind: FlightKind, fits: boolean): Flight => ({ pair, kind, fits, again: false });
      const met = shuffled(
        partners.filter(({ id }) => !known.has(id)),
        random,
      );
      const asked = shuffled(
        [...partners.map((pair) => flight(pair, "ask", true)), ...strangers.map((pair) => flight(pair, "ask", false))],
        random,
      );
      // Asked right after it was shown, a word would test nothing.
      if (asked[0]?.pair === met.at(-1)) asked.push(...asked.splice(0, 1));
      return { head, flights: [...met.map((pair) => flight(pair, "meet", true)), ...asked] };
    });
    this.total = this.plan.reduce((sum, { flights }) => sum + flights.length, 0);
  }

  /** How fast the skier goes just now. */
  get swift(): number {
    return this.speed * swiftness(this.dist);
  }

  /** Catch the word on its way; with none, a hop for the fun of it. */
  jump(): void {
    if (this.over) return;
    if (this.word) this.word.wanted = true;
    else if (!this.air) this.leave(HOP);
  }

  tick(dt: number): void {
    if (this.over) return;
    this.slide(dt);
    const { word } = this;
    if (word) {
      this.leap(word);
      if (this.dist >= word.at) this.pass(word);
      return;
    }
    this.rest -= dt;
    if (this.rest <= 0) this.next();
  }

  private slide(dt: number): void {
    this.dist += this.swift * dt;
    const snow = ground(this.dist);
    if (!this.air) {
      this.y = snow;
      return;
    }
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    if (this.y > snow) return;
    this.y = snow;
    this.air = false;
    this.on({ type: "land" });
  }

  private leave(vy: number): void {
    this.air = true;
    this.vy = vy;
    this.on({ type: "jump" });
  }

  /** Aimed so that the lantern is met in flight, whether the decision came early or at the last moment. */
  private leap(word: Word): void {
    if (!word.wanted || this.air) return;
    if (this.dist < word.at && this.placeIn(LEAP) < word.at) return;
    const time = Math.max(this.timeTo(word.at), 0.05);
    this.leave(Math.min(STRONGEST, (ground(word.at) + CATCH - this.y) / time + (GRAVITY * time) / 2));
  }

  private pass(word: Word): void {
    const { pair, kind, fits, again, wanted } = word;
    const outcome: Outcome = fits ? (wanted ? "caught" : "missed") : wanted ? "wrong" : "passed";
    const lost = outcome === "wrong" ? this.tail.length : 0;
    this.word = null;
    this.answer = { pair, kind, outcome };
    this.rest = this.calm ? BREATH.calm : BREATH.usual;
    if (outcome === "caught") this.tail = [...this.tail, pair];
    if (outcome === "wrong") this.tail = [];
    this.best = Math.max(this.best, this.tail.length);
    if (kind === "ask") this.grade(word, outcome === "caught" || outcome === "passed");
    // A pair only shown was not asked for yet, so letting it go by costs nothing.
    if (kind === "meet" || again || outcome === "caught" || outcome === "passed") this.done += 1;
    if (!this.calm) this.pace = Math.min(PACE.most, PACE.start + this.tail.length * PACE.step);
    this.on({ type: "answer", answer: this.answer, lost });
  }

  private grade({ pair, kind, fits, again }: Word, good: boolean): void {
    if (!again) {
      this.asked += 1;
      if (good) this.right += 1;
    }
    if ((fits || !good) && !this.played.has(pair.id)) this.played.set(pair.id, good);
    if (good) return;
    this.missed.set(pair.id, pair);
    if (again) return;
    const { flights } = this.plan[0] ?? {};
    flights?.splice(Math.min(COMES_BACK_AFTER, flights.length), 0, { pair, kind, fits, again: true });
  }

  private next(): void {
    // Not in the air and not between two words: the place of the next one is worked out from an even speed.
    if (this.air) return;
    const [family] = this.plan;
    if (!family) {
      this.over = true;
      this.on({ type: "end" });
      return;
    }
    if (family.head !== this.head) {
      this.head = family.head;
      this.answer = null;
      this.rest = NEW_HEAD;
      this.on({ type: "head" });
      return;
    }
    const flight = family.flights.shift();
    if (!flight) {
      this.plan.shift();
      this.rest = 0;
      return;
    }
    this.speed = this.pace;
    this.word = { ...flight, at: this.placeIn(this.calm ? CHOOSE.calm : CHOOSE.usual), wanted: false };
    this.on({ type: "word" });
  }

  /** Where the skier will be after so many seconds. */
  private placeIn(seconds: number): number {
    let x = this.dist;
    for (let left = seconds; left > 0; left -= 1 / 60) x += (this.speed * swiftness(x)) / 60;
    return x;
  }

  /** Not the way divided by the speed: a hill between here and there would spoil the aim. */
  private timeTo(place: number): number {
    let seconds = 0;
    for (let x = this.dist; x < place; seconds += 1 / 60) x += (this.speed * swiftness(x)) / 60;
    return seconds;
  }
}
