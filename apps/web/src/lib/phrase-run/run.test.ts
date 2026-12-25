import {
  phrasesFor,
  RUN_LEVELS,
  RUN_TOPICS,
  type RunLevel,
  type RunPhrase,
  type RunTopic,
} from "@polyglot/core/run-phrases";
import phrasesJson from "@polyglot/core/run-phrases.json";
import { describe, expect, it } from "vitest";
import { LIVES, Run, type RunEvent, type RunOptions, type Thing, type ThingKind, TRAIN } from "./run";

/**
 * Spec:
 * - Whoever knows the words and dodges in time always reaches the end, at every level, calm or not.
 * - A wrong word costs a life, is listed at the end and comes back once; three right in a row give a life back.
 * - One press clears a barrier, and one reaches the roof of a train standing next in the lane; two still do. No early or late press inside the window fails.
 * - Phrases of earlier runs come back only when the new ones have run out, the longest ago first.
 * - Any one topic alone is enough for a whole run, at every level.
 * - Obstacles of the first run cost nothing.
 * - Words show only after the obstacles: nobody reads and dodges at once.
 * - From the moment the words show, there are at least 4.5 s to choose, 6.5 s in a calm run: the same at every stretch, for the second word of a phrase and after a mistake.
 */
const PHRASES = phrasesJson as unknown as readonly RunPhrase[];
const of = (level: RunLevel, topics: readonly RunTopic[] = RUN_TOPICS) => phrasesFor(PHRASES, level, topics);
const TICK = 1 / 120;

/** The same run every time: a test that fails must fail again. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function track(options: RunOptions = {}, level: RunLevel = "B1") {
  const events: RunEvent[] = [];
  const run = new Run(of(level), { random: dice(7), ...options, on: (event) => events.push(event) });
  return { run, events, count: (type: RunEvent["type"]) => events.filter((event) => event.type === type).length };
}

/** Sees every obstacle in time; `answers` decides whether it takes the right word. */
function play(run: Run, answers: () => boolean = () => true): number {
  let seconds = 0;
  let goal: number | null = null;
  let seen: Run["gate"] = null;
  while (!run.over && seconds < 600) {
    seconds += TICK;
    const ahead = run.things.filter(
      ({ kind, knocked, at, length }) => kind !== "coin" && !knocked && at + length > run.dist - 0.6,
    );
    const start = Math.min(...ahead.map(({ at }) => at));
    const row = ahead.filter(({ at }) => at < start + 1);
    const away = start - run.dist;
    if (row.length > 0 && away < run.speed * 0.66) {
      const inLane = (lane: number) => row.find((thing) => thing.lane === lane);
      const cost = (lane: number) => {
        const thing = inLane(lane);
        return (thing ? (thing.length > 0 ? 50 : 2) : 0) + Math.abs(lane - run.lane);
      };
      const best = [0, 1, 2].sort((a, b) => cost(a) - cost(b))[0] ?? 1;
      if (best !== run.lane) run.move(best > run.lane ? 1 : -1);
      const thing = inLane(run.lane);
      if (thing?.kind === "j" && away > 0 && away < run.speed * 0.24 && !run.air) run.jump();
      if (thing && thing.length > 0 && away < run.speed * 0.6 && away > -0.4) {
        if (!run.air && run.ground === 0) run.jump();
      }
      if (thing?.kind === "s" && away < run.speed * 0.18 && run.slide === 0) run.duck();
    }
    const { gate } = run;
    if (gate?.open && gate !== seen) {
      seen = gate;
      const right = answers();
      goal = gate.words.findIndex((word) => (word === gate.right) === right);
    }
    if (gate?.open && goal !== null && goal !== run.lane) run.steer(goal);
    run.tick(TICK);
  }
  return seconds;
}

/** An empty way with one row ahead, at full speed. */
function rowAhead(kind: ThingKind, length = 0, calm = false, step = 0) {
  const tracked = track({ calm });
  const { run } = tracked;
  run.things = [];
  run.gate = null;
  run.step = step;
  for (let i = 0; i < 400; i += 1) run.tick(TICK);
  const at = run.dist + 30;
  run.things = [0, 1, 2].map(
    (lane): Thing => ({
      kind,
      lane,
      at,
      length,
      height: 0,
      lesson: false,
      passed: false,
      taken: false,
      knocked: false,
      cleared: false,
    }),
  );
  return { ...tracked, at };
}

describe("the phrases of a run", () => {
  it("are new while there are any, then those met the longest ago", () => {
    // Two runs' worth: eight phrases for each stretch.
    const pool = [0, 1, 2].flatMap((step) =>
      of("B1")
        .filter((phrase) => phrase.step === step)
        .slice(0, 8),
    );
    const idsOf = (met: readonly string[], seed: number) =>
      new Run(pool, { met, random: dice(seed) }).phrases.map(({ id }) => id);
    const first = idsOf([], 7);
    const second = idsOf(first, 7);
    expect(second.filter((id) => first.includes(id))).toEqual([]);
    expect(first.length + second.length).toBe(pool.length);
    expect(idsOf([...first, ...second], 99).sort()).toEqual([...first].sort());
  });
});

describe("the whole run", () => {
  it.each(RUN_LEVELS)("is always finished by whoever knows the words and dodges in time: %s", (level) => {
    for (const calm of [false, true])
      for (let seed = 1; seed <= 12; seed += 1) {
        const { run } = track({ calm, random: dice(seed) }, level);
        const seconds = play(run);
        expect(run.lives).toBe(LIVES);
        expect(run.solved).toBe(12);
        expect(run.right).toBe(run.gates);
        expect(run.missed.size).toBe(0);
        expect(seconds).toBeLessThan(calm ? 240 : 180);
      }
  });

  it.each(RUN_TOPICS)("runs to the end on one topic alone: %s", (topic) => {
    for (const level of RUN_LEVELS) {
      const run = new Run(of(level, [topic]), { random: dice(5) });
      play(run);
      expect(run.solved).toBe(12);
      expect(new Set(run.phrases.map((phrase) => phrase.topic))).toEqual(new Set([topic]));
    }
  });

  it("ends when three words are wrong, and names their phrases", () => {
    const { run, events } = track();
    play(run, () => false);
    expect(run.lives).toBe(0);
    expect(run.missed.size).toBeGreaterThan(0);
    expect(events.at(-1)).toEqual({ type: "end", won: false });
  });

  it("brings a missed phrase back once, and gives a life for three right in a row", () => {
    const { run, events, count } = track();
    let asked = 0;
    play(run, () => {
      asked += 1;
      return asked !== 1;
    });
    const [missed] = run.missed.values();
    const seen = events.filter((event) => event.type === "phrase" && event.phrase.id === missed?.id);
    expect(seen).toMatchObject([
      { clean: false, back: true },
      { clean: true, back: false },
    ]);
    expect(count("life")).toBe(1);
    expect(run.lives).toBe(LIVES);
    expect(run.solved).toBe(12);
  });

  it("shows the words only when the last obstacle is behind", () => {
    const { run, events } = track({}, "C1");
    let open = 0;
    while (!run.over && open < 40 && run.dist < 4000) {
      const before = events.length;
      run.lives = LIVES;
      run.tick(TICK);
      if (!events.slice(before).some(({ type }) => type === "words")) continue;
      open += 1;
      expect(run.things.filter(({ kind, at, length }) => kind !== "coin" && at + length > run.dist)).toEqual([]);
    }
    expect(open).toBeGreaterThan(5);
  });

  it.each([
    [false, 4.5],
    [true, 6.5],
  ])("leaves the same time to choose a word at every stretch (calm: %s, %s s)", (calm, least) => {
    for (const level of RUN_LEVELS)
      for (const knows of [true, false]) {
        let clock = 0;
        let shown = 0;
        const times: number[][] = [[], [], []];
        const run: Run = new Run(of(level), {
          calm,
          random: dice(3),
          on: ({ type }) => {
            if (type === "words") shown = clock;
            if (type === "gate") times[run.step]?.push(clock - shown);
          },
        });
        while (!run.over && clock < 600) {
          clock += TICK;
          run.lives = LIVES;
          run.things = [];
          const { gate } = run;
          if (gate?.open) run.steer(gate.words.findIndex((word) => (word === gate.right) === knows));
          run.tick(TICK);
        }
        for (const stretch of times) {
          expect(stretch.length).toBeGreaterThan(0);
          expect(Math.min(...stretch)).toBeGreaterThan(least - 0.05);
        }
      }
  });

  it("takes no life for an obstacle of the first run's lessons", () => {
    const { run, count } = track({ teach: true });
    while (run.gates < 1) run.tick(TICK);
    expect(count("hit")).toBe(1);
    expect(run.lives + (run.gates - run.right)).toBe(LIVES);
  });
});

describe("the movements", () => {
  /** Metres before the row at which one press still clears it. */
  const window = (kind: "j" | "s", calm: boolean): number[] =>
    Array.from({ length: 80 }, (_, i) => i / 10).filter((early) => {
      const { run, at } = rowAhead(kind, 0, calm);
      let pressed = false;
      while (run.dist < at + 3) {
        if (!pressed && at - run.dist <= early) {
          if (kind === "j") run.jump();
          else run.duck();
          pressed = true;
        }
        run.tick(TICK);
      }
      return run.lives === LIVES;
    });

  it.each([
    ["j", false],
    ["j", true],
    ["s", false],
    ["s", true],
  ] as const)("one press in time clears a barrier (%s, calm: %s), with no gap in the window", (kind, calm) => {
    const good = window(kind, calm);
    const first = good[0] ?? 0;
    const last = good.at(-1) ?? 0;
    expect((last - first) / (12.5 * (calm ? 0.68 : 1))).toBeGreaterThan(0.4);
    expect(good).toHaveLength(Math.round((last - first) * 10) + 1);
  });

  /** Presses up once, `early` seconds before the train, and maybe again right after, as a double swipe. */
  const boards = (early: number, step: number, calm: boolean, twice = false): boolean => {
    const { run, at, count } = rowAhead("T", TRAIN, calm, step);
    let presses = 0;
    while (run.dist < at + TRAIN + 0.5) {
      const left = (at - run.dist) / run.speed;
      if ((presses === 0 && left <= early) || (twice && presses === 1 && left <= early - 0.15)) {
        run.jump();
        presses += 1;
      }
      run.tick(TICK);
    }
    return count("roof") === 1 && run.lives === LIVES;
  };

  it.each([
    [0, false],
    [0, true],
    [1, false],
    [2, false],
    [2, true],
  ])("one press reaches the roof of a train, early or late (stretch %s, calm: %s)", (step, calm) => {
    for (let early = 0.08; early < 0.89; early += 0.02) {
      expect(boards(early, step, calm), `${early.toFixed(2)} s before`).toBe(true);
      expect(boards(early, step, calm, true), `twice, ${early.toFixed(2)} s before`).toBe(true);
    }
  });

  it("jumps high only for a train that is next in the same lane", () => {
    const { run, at, count } = rowAhead("T", TRAIN);
    const [train] = run.things;
    run.things = run.things.map((thing) => (thing.lane === 1 ? { ...thing, kind: "j" as const, length: 0 } : thing));
    if (train) run.things.push({ ...train, lane: 1, at: at + 4 });
    while (at - run.dist > 3) run.tick(TICK);
    run.jump();
    expect([count("jump"), count("leap")]).toEqual([1, 0]);
  });

  it("running into a train sideways bounces off and costs nothing", () => {
    const { run, at, count } = rowAhead("T", TRAIN);
    run.things = run.things.filter(({ lane }) => lane !== 1);
    while (run.dist < at + 3) run.tick(TICK);
    run.move(1);
    expect(run.lane).toBe(1);
    expect(count("bump")).toBe(1);
    expect(run.lives).toBe(LIVES);
  });
});
