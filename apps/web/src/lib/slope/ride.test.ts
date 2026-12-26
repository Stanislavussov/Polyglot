import { headOf, PAIR_KINDS, PAIR_LEVELS, type WordPair } from "@polyglot/core/slope-pairs";
import pairsJson from "@polyglot/core/slope-pairs.json";
import { describe, expect, it } from "vitest";
import { rememberRide } from "../../client/slope-store";
import {
  type Answer,
  chooseFamilies,
  type Family,
  familiesOf,
  ground,
  Ride,
  type RideOptions,
  type Word,
} from "./ride";

/**
 * Spec:
 * - The skier holds one word at a time and rides on by itself; a jump catches the word that comes, no jump lets it go by.
 * - A pressed jump always reaches the word, however early or late it was pressed while the word was open.
 * - A new partner is first shown as one, then asked for later while the same word is held; one met before is asked at once.
 * - A caught partner joins the tail. A caught stranger breaks it; a partner let go does not. Either mistake comes back once.
 * - The result counts both kinds of answer, so jumping at everything is no perfect ride.
 * - Whatever is done, nothing at all included, the ride ends.
 * - From the word to the lantern there are at least 3.9 s, 6.9 s with no hurry, at any speed.
 * - Only words marked as not fitting come as strangers.
 * - What is due comes first, then what is new, then what was met longest ago.
 * - Every pair comes up as a right answer sooner or later, a word with a single partner included. Two such words at most
 *   share a ride with bigger families, so a ride always asks about as many words.
 */
const PAIRS = pairsJson as unknown as readonly WordPair[];
const EASY = PAIRS.filter(({ kind, level }) => kind === "phrasal" && level === "A2");
const TICK = 1 / 120;
const ALL = new Set(PAIRS.map(({ id }) => id));

function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

type Act = "catch" | "leave";
const right = ({ fits }: Word): Act => (fits ? "catch" : "leave");

/** Rides to the end; `act` decides about each word `after` seconds. */
function play(options: RideOptions = {}, act: (word: Word, index: number) => Act = right, after = 1, seed = 7) {
  const answers: (Answer & { head: string; tail: number })[] = [];
  const waits: number[] = [];
  let seconds = 0;
  let shown = 0;
  let open = "leave" as Act;
  const ride: Ride = new Ride(chooseFamilies(EASY, {}, 100, dice(seed)), {
    random: dice(seed),
    ...options,
    on: (event) => {
      if (event.type === "word" && ride.word) {
        shown = seconds;
        open = act(ride.word, answers.length);
      }
      if (event.type === "answer") {
        waits.push(seconds - shown);
        answers.push({ ...event.answer, head: ride.head, tail: ride.tail.length });
      }
    },
  });
  while (!ride.over && seconds < 900) {
    seconds += TICK;
    ride.tick(TICK);
    if (ride.word && !ride.word.wanted && open === "catch" && seconds - shown >= after) ride.jump();
    expect(ride.y).toBeGreaterThanOrEqual(ground(ride.dist) - 1e-9);
  }
  return { ride, answers, waits, seconds };
}

describe("the ride", () => {
  it("catches every partner and lets every stranger go by", () => {
    const { ride, answers, seconds } = play();
    expect(ride.over).toBe(true);
    expect(ride.missed.size).toBe(0);
    expect(ride.done).toBe(ride.total);
    expect(new Set(answers.map(({ outcome }) => outcome))).toEqual(new Set(["caught", "passed"]));
    expect(ride.played.size).toBe(9);
    expect([ride.right, ride.asked]).toEqual([15, 15]);
    expect(ride.best).toBe(18);
    expect(seconds).toBeLessThan(190);
  });

  it("reaches the word whenever the jump is pressed, from the first moment to the last", () => {
    for (const after of [0, 0.5, 1.5, 2.5, 3.2, 3.7, 3.85])
      for (const seed of [3, 11]) expect(play({}, right, after, seed).ride.missed.size, `${after} s`).toBe(0);
  });

  it("shows a new partner before asking for it, never right before", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { answers } = play({}, right, 1, seed);
      for (const { id } of EASY.filter((pair) =>
        answers.some(({ pair: other, kind }) => other === pair && kind === "meet"),
      )) {
        const places = answers.flatMap((answer, i) =>
          answer.pair.id === id && headOf(answer.pair) === answer.head ? [i] : [],
        );
        expect(answers[places[0] ?? 0]?.kind).toBe("meet");
        expect((places[1] ?? 0) - (places[0] ?? 0)).toBeGreaterThan(1);
      }
    }
    expect(play({ known: ALL }).answers.every(({ kind }) => kind === "ask")).toBe(true);
  });

  it("breaks the tail on a stranger, keeps it when a partner is let go, and brings either back once", () => {
    const wrongOnce = (fits: boolean) => {
      let done = false;
      return play({ known: ALL }, (word, index) => {
        if (done || index < 2 || word.fits !== fits) return right(word);
        done = true;
        return word.fits ? "leave" : "catch";
      });
    };
    const stranger = wrongOnce(false);
    const broken = stranger.answers.findIndex(({ outcome }) => outcome === "wrong");
    expect(stranger.answers[broken]?.tail).toBe(0);
    const partner = wrongOnce(true);
    const missed = partner.answers.findIndex(({ outcome }) => outcome === "missed");
    expect(partner.answers[missed]?.tail).toBe(partner.answers[missed - 1]?.tail);
    for (const { ride, answers } of [stranger, partner]) {
      expect(answers).toHaveLength(ride.total + 1);
      expect(ride.missed.size).toBe(1);
      expect(ride.done).toBe(ride.total);
    }
    expect([...partner.ride.played.values()].filter((good) => !good)).toHaveLength(1);
  });

  it("ends for whoever never jumps and for whoever always does", () => {
    for (const [act, right] of [
      ["leave", 6],
      ["catch", 9],
    ] as const) {
      const { ride } = play({}, () => act);
      expect(ride.over).toBe(true);
      expect(ride.done).toBe(ride.total);
      expect([ride.right, ride.asked]).toEqual([right, 15]);
    }
  });

  it("gives the same time to decide at any speed, and more with no hurry", () => {
    expect(Math.min(...play().waits)).toBeGreaterThan(3.9);
    expect(Math.min(...play({ calm: true }).waits)).toBeGreaterThan(6.9);
  });

  it("hops when no word is on its way", () => {
    const ride = new Ride(chooseFamilies(EASY, {}, 100, dice(1)));
    ride.jump();
    expect(ride.air).toBe(true);
    for (let t = 0; t < 1.5; t += TICK) ride.tick(TICK);
    expect(ride.air).toBe(false);
  });
});

describe("the families of a ride", () => {
  const day = 100;
  const TOPICS = PAIR_KINDS.flatMap((kind) =>
    PAIR_LEVELS.map((level) => ({
      name: `${kind} ${level}`,
      all: PAIRS.filter((pair) => pair.kind === kind && pair.level === level),
    })),
  );
  const partnersOf = (families: readonly Family[]) => families.flatMap(({ partners }) => partners.map(({ id }) => id));
  const allRight = (families: readonly Family[]) => new Map(partnersOf(families).map((id) => [id, true]));

  it("leave no pair out and have strangers known not to fit", () => {
    for (const { name, all } of TOPICS) {
      const families = familiesOf(all);
      expect(partnersOf(families).sort(), name).toEqual(all.map(({ id }) => id).sort());
      for (const { head, strangers } of families) {
        expect(strangers.length, `${name} ${head}`).toBeGreaterThan(2);
        for (const { words } of strangers) expect(words.indexOf(head)).toBeGreaterThan(0);
      }
    }
  });

  it("ask for every pair of the dataset within nine rides of one evening", () => {
    const caught = new Set<string>();
    for (const { all } of TOPICS) {
      const random = dice(3);
      let knowledge = {};
      for (let i = 0; i < 9; i += 1) {
        const ride = new Ride(chooseFamilies(all, knowledge, day, random), {
          random,
          known: new Set(Object.keys(knowledge)),
          on: ({ type }) => {
            if (type === "word" && ride.word?.fits) ride.jump();
          },
        });
        while (!ride.over) ride.tick(TICK * 2);
        for (const [id, good] of ride.played) if (good) caught.add(id);
        knowledge = rememberRide(knowledge, ride.played, day);
      }
    }
    expect([...ALL].filter((id) => !caught.has(id))).toEqual([]);
  });

  it("make rides of one length, with room for no more than two words of a single partner", () => {
    for (const { name, all } of TOPICS) {
      let knowledge = {};
      for (let i = 0; i < 8; i += 1) {
        const families = chooseFamilies(all, knowledge, day + i, dice(i + 1));
        const partners = partnersOf(families).length;
        const asked = partners + families.flatMap(({ strangers }) => strangers).length;
        expect(asked, name).toBeGreaterThan(14);
        expect(asked, name).toBeLessThan(17);
        // Jumping at everything is right this often, and no more.
        expect(partners / asked, name).toBeLessThanOrEqual(0.6);
        expect(families.filter((family) => family.partners.length < 3).length, name).toBeLessThan(3);
        knowledge = rememberRide(knowledge, allRight(families), day + i);
      }
    }
  });

  it("begin with what is due and leave for later what is not", () => {
    const all = PAIRS.filter(({ kind, level }) => kind === "phrasal" && level === "B2");
    const [due, early] = all.filter(({ words }) => words[0] === "up");
    const knowledge = {
      [due?.id ?? ""]: { good: 1, due: day },
      [early?.id ?? ""]: { good: 2, due: day + 3 },
    };
    for (const seed of [1, 2, 3, 4, 5]) {
      const ids = partnersOf(chooseFamilies(all, knowledge, day, dice(seed)));
      expect(ids).toContain(due?.id);
      expect(ids).not.toContain(early?.id);
    }
  });

  it("bring back what was met longest ago when nothing is new or due", () => {
    const { all } = TOPICS.find(({ name }) => name === "phrasal B2") as (typeof TOPICS)[number];
    let knowledge = rememberRide({}, new Map(all.map(({ id }) => [id, true])), day);
    let before: readonly string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const families = chooseFamilies(all, knowledge, day, dice(i + 1));
      const [oldest = ""] = Object.keys(knowledge);
      expect(partnersOf(families)).toContain(oldest);
      const small = families.filter(({ partners }) => partners.length < 3).flatMap(({ partners }) => partners);
      // There are three words of one partner here: at most one of the two can be the same as a ride ago.
      expect(small.filter(({ id }) => before.includes(id)).length).toBeLessThan(2);
      before = partnersOf(families);
      knowledge = rememberRide(knowledge, allRight(families), day);
    }
  });
});
