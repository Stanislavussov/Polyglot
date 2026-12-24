import { describe, expect, it } from "vitest";
import type { WordPair } from "./pairs";
import pairsJson from "./pairs.json";
import { choosePairs, columnOf, type Gate, middleOf, Ride, type RideEvent, type RideOptions } from "./ride";

/**
 * Spec:
 * - A new pair is first shown with its answer, then asked for later in the same ride; one met before is asked at once.
 * - A wrong word costs no life: the pair comes back after two others, at most twice, and is listed at the end.
 * - Whatever is answered, the ride ends.
 * - From the words to the gate there are at least 6.5 s, 11 s with no hurry: at any speed and after any crash.
 * - A tree slows the hero down but never decides a word: none stands near a gate. With no hurry there are none.
 * - Right words in a row make the ride faster; a wrong one takes the speed away.
 * - What is due comes first, then what is new, then the rest.
 */
const PAIRS = (pairsJson as unknown as readonly WordPair[]).filter(
  ({ kind, level }) => kind === "phrasal" && level === "A2",
);
const TICK = 1 / 120;
const ALL = new Set(PAIRS.map(({ id }) => id));

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Rides to the end, answering as `answers` says. */
function play(options: RideOptions = {}, answers: (gate: Gate) => boolean = () => true, count = 6) {
  const events: RideEvent[] = [];
  const waits: number[] = [];
  const speeds: number[] = [];
  let seconds = 0;
  let asked = 0;
  const ride: Ride = new Ride(PAIRS.slice(0, count), {
    random: dice(7),
    ...options,
    on: (event) => {
      events.push(event);
      if (event.type === "question") {
        const { gate } = event;
        const right = gate.words.indexOf(gate.pair.words[0]);
        asked = seconds;
        ride.steer(middleOf(answers(gate) ? right : (right + 1) % 3));
        expect(ride.trees.every(({ at }) => Math.abs(at - gate.at) > 1)).toBe(true);
      }
      if (event.type === "gate") {
        waits.push(seconds - asked);
        speeds.push(ride.speed);
      }
    },
  });
  while (!ride.over && seconds < 900) {
    seconds += TICK;
    ride.tick(TICK);
  }
  const gates = events.flatMap((event) => (event.type === "gate" ? [event.gate] : []));
  return { ride, events, gates, waits, speeds, seconds };
}

describe("the slope", () => {
  it("shows a new pair first and asks for it later in the same ride", () => {
    const { ride, gates } = play();
    expect(ride.over).toBe(true);
    for (const pair of PAIRS.slice(0, 6))
      expect(gates.filter((gate) => gate.pair === pair).map(({ kind }) => kind)).toEqual(["meet", "ask"]);
    expect(ride.done).toBe(6);
    expect(ride.best).toBe(6);
    expect(ride.missed.size).toBe(0);
  });

  it("asks at once for what was met on an earlier ride", () => {
    expect(play({ known: ALL }).gates.every(({ kind }) => kind === "ask")).toBe(true);
  });

  it("brings a missed pair back after two others and then lets it go", () => {
    let first = true;
    const { ride, gates } = play({ known: ALL }, () => {
      const good = !first;
      first = false;
      return good;
    });
    expect(gates.map(({ pair }) => pair.id).lastIndexOf(gates[0]?.pair.id ?? "")).toBe(3);
    expect(gates).toHaveLength(7);
    expect(ride.done).toBe(6);
    expect([...ride.missed.keys()]).toEqual([gates[0]?.pair.id]);
    expect(ride.played.get(gates[0]?.pair.id ?? "")).toBe(false);
  });

  it("ends even when every answer is wrong", () => {
    const { ride, gates } = play({ known: ALL }, () => false);
    expect(ride.over).toBe(true);
    expect(gates).toHaveLength(18);
    expect(ride.done).toBe(6);
    expect(ride.streak).toBe(0);
  });

  it("gives the same time to choose at any speed, and more with no hurry", () => {
    for (const seed of [1, 7, 42]) {
      expect(Math.min(...play({ random: dice(seed), known: ALL }).waits)).toBeGreaterThan(6.4);
      expect(Math.min(...play({ random: dice(seed), known: ALL, calm: true }).waits)).toBeGreaterThan(10.9);
    }
  });

  it("speeds up with right words in a row and slows down after a wrong one", () => {
    const { speeds } = play({ known: ALL, calm: false }, ({ pair }) => pair !== PAIRS[4]);
    expect(speeds[3]).toBeGreaterThan(speeds[0] ?? 9);
    expect(speeds[5]).toBeLessThan(speeds[4] ?? 0);
  });

  it("has trees to ride round, which only slow the hero down, and none with no hurry", () => {
    const calm = play({ calm: true });
    expect(calm.ride.trees).toEqual([]);
    expect(calm.events.some(({ type }) => type === "crash")).toBe(false);
    const ride = new Ride(PAIRS.slice(0, 1), { random: dice(3) });
    ride.tick(TICK);
    ride.trees = [{ x: ride.x, at: ride.dist + 0.1, size: 1, hit: false }];
    const before = ride.speed;
    ride.tick(TICK);
    expect(ride.speed).toBeLessThan(before);
    expect(ride.over).toBe(false);
  });

  it("goes where it is steered: to a column, or sideways while a key is held", () => {
    const ride = new Ride(PAIRS, { calm: true });
    const wait = (seconds: number) => {
      for (let t = 0; t < seconds; t += TICK) ride.tick(TICK);
    };
    for (const column of [0, 1, 2]) {
      ride.steer(middleOf(column));
      wait(0.9);
      expect(columnOf(ride.x)).toBe(column);
    }
    ride.hold(-1);
    wait(1.2);
    ride.hold(0);
    expect(columnOf(ride.x)).toBe(0);
  });
});

describe("the pairs of a ride", () => {
  const day = 100;
  it("takes what is due, then what is new, then the rest", () => {
    const [due, early] = PAIRS;
    const knowledge = {
      [due?.id ?? ""]: { good: 1, due: day },
      [early?.id ?? ""]: { good: 2, due: day + 3 },
    };
    const chosen = choosePairs(PAIRS, knowledge, day, dice(5));
    expect(chosen).toHaveLength(6);
    expect(chosen).toContain(due);
    expect(chosen).not.toContain(early);
  });

  it("still finds a ride when everything is known and nothing is due", () => {
    const knowledge = Object.fromEntries(PAIRS.map(({ id }, i) => [id, { good: 3, due: day + 1 + i }]));
    const chosen = choosePairs(PAIRS, knowledge, day, dice(5));
    expect(new Set(chosen)).toEqual(new Set(PAIRS.slice(0, 6)));
  });
});
