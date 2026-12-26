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
import {
  HUNT_COINS,
  isObstacle,
  LIVES,
  Run,
  type RunEvent,
  type RunOptions,
  STACK,
  type Thing,
  type ThingKind,
} from "./run";

/**
 * Spec:
 * - Whoever knows the words and dodges in time always reaches the end, at every level, calm or not.
 * - Nothing ends a run early: whoever misses every word still meets all twelve phrases and is told that they made it.
 * - A wrong word or a crash costs coins, and the streak. Never below zero, and never a coin of a finished phrase: those are in the bank.
 * - No lives then: none is counted, none lies on the way or comes for a streak, and a spare one stays in the bag.
 * - A wrong word is listed at the end and comes back once.
 * - With three lives, only when the learner asks for them: a wrong word or a crash costs a life and nothing else, the last one ends the run,
 *   three right in a row give a life back.
 * - One press clears a barrier, and one reaches the top of a stack of books standing next in the lane; two still do. No early or late press inside the window fails.
 * - Phrases missed in earlier runs come first, those missed the longest ago before the others, in at most half of each stretch while there are new ones.
 * - Other phrases of earlier runs come back only when the new ones have run out, the longest ago first.
 * - Any one topic alone is enough for a whole run, at every level.
 * - Obstacles of the first run cost nothing.
 * - Words show only after the obstacles: nobody reads and dodges at once.
 * - From the moment the words show, there are at least 4.5 s to choose, 6.5 s in a calm run: the same at every stretch, for the second word of a phrase, after a mistake, a rocket or a dash.
 * - A press up at an open gate, once the last obstacle is surely behind, is a dash: sooner at the gate, twice the coins for a right word.
 * - A rocket goes faster through every obstacle, and slows down before the words appear.
 * - A magnet brings the coins of every lane until the next phrase is over.
 * - A shield takes one crash, never a wrong word; a spare life goes on after the last one is lost. Each is spent only then.
 * - A hint takes one wrong word off a gate, once.
 * - Each three right words in a row make a coin worth one more, up to three; a wrong word begins again from one.
 * - A short run, the first look at the game in onboarding, is three phrases of the first stretch: a missed one does not come back.
 * - After the first stretch the letters of a word already met lie on the way, one in each phrase, in order; the whole word brings coins.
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

/** With three lives unless told otherwise: they show whether anything was hit. */
function track(options: RunOptions = {}, level: RunLevel = "B1") {
  const events: RunEvent[] = [];
  const run = new Run(of(level), { random: dice(7), threeLives: true, ...options, on: (event) => events.push(event) });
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
      (thing) => isObstacle(thing) && !thing.knocked && thing.at + thing.length > run.dist - 0.6,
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

describe("a short run", () => {
  const short = (options: RunOptions = {}) => track({ short: true, teach: true, threeLives: false, ...options }, "A1");

  it("is over after three phrases of the first stretch, in under a minute", () => {
    const { run, count } = short();
    expect(play(run)).toBeLessThan(60);
    expect(run.phrases.map(({ step }) => step)).toEqual([0, 0, 0]);
    expect(run).toMatchObject({ over: true, right: 3, solved: 3, step: 0 });
    expect(count("step")).toBe(0);
  });

  it("does not ask a missed phrase again", () => {
    const { run, events } = short();
    play(run, () => false);
    expect(run).toMatchObject({ over: true, gates: 3, solved: 3 });
    expect(run.missed.size).toBe(3);
    expect(events).toContainEqual({ type: "end", won: true });
  });
});

describe("the phrases missed in earlier runs", () => {
  const B1 = of("B1");
  const runOf = (missed: readonly string[], met: readonly string[], seed: number, pool = B1) =>
    new Run(pool, { missed, met, random: dice(seed) }).phrases.map(({ id }) => id);
  const firstOf = (step: number, count: number): string[] =>
    B1.filter((phrase) => phrase.step === step)
      .slice(0, count)
      .map(({ id }) => id);

  it("come in the next run, whenever it is, beside new ones", () => {
    const missed = [0, 1, 2].flatMap((step) => firstOf(step, 2));
    for (let seed = 1; seed <= 20; seed += 1) {
      const ids = runOf(missed, missed, seed);
      expect(ids).toEqual(expect.arrayContaining(missed));
      expect(new Set(ids).size).toBe(12);
    }
  });

  it("take at most half of a stretch, those missed the longest ago first", () => {
    const missed = firstOf(1, 4);
    for (let seed = 1; seed <= 20; seed += 1)
      expect(
        runOf(missed, missed, seed)
          .filter((id) => missed.includes(id))
          .sort(),
      ).toEqual(missed.slice(0, 2).sort());
  });

  it("come before phrases known already when nothing is new", () => {
    const pool = [0, 1, 2].flatMap((step) => B1.filter((phrase) => phrase.step === step).slice(0, 8));
    const missed = firstOf(1, 4);
    const ids = runOf(missed, [...pool.map(({ id }) => id).filter((id) => !missed.includes(id)), ...missed], 3, pool);
    expect(ids).toEqual(expect.arrayContaining(missed));
  });

  it("leave a run alone when they belong to another level or topic", () => {
    expect(runOf(["a1-1", "gone"], [], 5)).toEqual(runOf([], [], 5));
  });
});

describe("the whole run", () => {
  it.each(RUN_LEVELS)("is always finished by whoever knows the words and dodges in time: %s", (level) => {
    for (const calm of [false, true])
      for (let seed = 1; seed <= 12; seed += 1) {
        const { run, count } = track({ calm, threeLives: seed % 2 === 0, random: dice(seed) }, level);
        const seconds = play(run);
        expect(count("hit")).toBe(0);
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

  it("meets all twelve phrases and makes it to the end with every word wrong", () => {
    for (const level of RUN_LEVELS) {
      const { run, events } = track({ threeLives: false, spare: true }, level);
      play(run, () => false);
      const met = events.flatMap((event) => (event.type === "phrase" ? [event.phrase.id] : []));
      expect(new Set(met).size).toBe(12);
      expect(run.solved).toBe(12);
      expect(run.missed.size).toBe(12);
      expect(events.at(-1)).toEqual({ type: "end", won: true });
    }
  });

  it("goes on to the end for whoever runs into everything", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const { run, count } = track({ threeLives: false, random: dice(seed) }, "C1");
      while (!run.over && run.dist < 20_000) run.tick(TICK);
      expect(count("hit")).toBeGreaterThan(LIVES);
      expect(run.solved).toBe(12);
    }
  });

  it("without lives neither lays a heart on the way, nor gives a life for a streak, nor takes the spare one", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const items = new Set<ThingKind>();
      let asked = 0;
      const { run, events, count } = track({ threeLives: false, spare: true, random: dice(seed) });
      play(run, () => {
        for (const { kind } of run.things) items.add(kind);
        asked += 1;
        return asked % 5 !== 0;
      });
      expect(run.best).toBeGreaterThan(3);
      expect(run.missed.size).toBeGreaterThan(1);
      expect(items).not.toContain("heart");
      expect(count("life")).toBe(0);
      expect(events.filter((event) => event.type === "saved" && event.by === "life")).toEqual([]);
      expect(run.spare).toBe(false);
    }
  });

  it("with three lives ends when three words are wrong, and names their phrases", () => {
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
      expect(run.things.filter((thing) => isObstacle(thing) && thing.at + thing.length > run.dist)).toEqual([]);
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

  /** Presses up once, `early` seconds before the stack, and maybe again right after, as a double swipe. */
  const boards = (early: number, step: number, calm: boolean, twice = false): boolean => {
    const { run, at, count } = rowAhead("T", STACK, calm, step);
    let presses = 0;
    while (run.dist < at + STACK + 0.5) {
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
  ])("one press reaches the top of a stack of books, early or late (stretch %s, calm: %s)", (step, calm) => {
    for (let early = 0.08; early < 0.89; early += 0.02) {
      expect(boards(early, step, calm), `${early.toFixed(2)} s before`).toBe(true);
      expect(boards(early, step, calm, true), `twice, ${early.toFixed(2)} s before`).toBe(true);
    }
  });

  it("jumps high only for a stack that is next in the same lane", () => {
    const { run, at, count } = rowAhead("T", STACK);
    const [stack] = run.things;
    run.things = run.things.map((thing) => (thing.lane === 1 ? { ...thing, kind: "j" as const, length: 0 } : thing));
    if (stack) run.things.push({ ...stack, lane: 1, at: at + 4 });
    while (at - run.dist > 3) run.tick(TICK);
    run.jump();
    expect([count("jump"), count("leap")]).toEqual([1, 0]);
  });

  it("running into a stack sideways bounces off and costs nothing", () => {
    const { run, at, count } = rowAhead("T", STACK);
    run.things = run.things.filter(({ lane }) => lane !== 1);
    while (run.dist < at + 3) run.tick(TICK);
    run.move(1);
    expect(run.lane).toBe(1);
    expect(count("bump")).toBe(1);
    expect(run.lives).toBe(LIVES);
  });
});

describe("what lies on the way", () => {
  const thingOf = (kind: ThingKind, lane: number, at: number, more: Partial<Thing> = {}): Thing => ({
    kind,
    lane,
    at,
    length: 0,
    height: 1,
    lesson: false,
    passed: false,
    taken: false,
    knocked: false,
    cleared: false,
    ...more,
  });
  /** An empty way with the given things ahead, by metres from the runner. */
  const way = (options: RunOptions, ...things: [ThingKind, number, number, Partial<Thing>?][]) => {
    const tracked = track(options);
    const { run } = tracked;
    run.things = [];
    run.gate = null;
    for (let i = 0; i < 400; i += 1) run.tick(TICK);
    run.things = things.map(([kind, lane, ahead, more]) => thingOf(kind, lane, run.dist + ahead, more));
    return tracked;
  };
  const go = (run: Run, metres: number): void => {
    const to = run.dist + metres;
    while (run.dist < to) run.tick(TICK);
  };
  /** Runs with every obstacle taken away until the words of the next gate are shown. */
  const toWords = (run: Run): void => {
    while (!run.gate?.open) {
      run.things = [];
      run.tick(TICK);
    }
  };
  const answer = (run: Run, right: boolean): void => {
    toWords(run);
    const { gate } = run;
    if (!gate) return;
    run.steer(gate.words.findIndex((word) => (word === gate.right) === right));
    while (run.gate === gate) run.tick(TICK);
  };

  it("a rocket goes faster through every obstacle and leaves the whole time to choose", () => {
    let clock = 0;
    let shown = 0;
    const times: number[] = [];
    const { run, events, count } = track({ random: dice(11) }, "C1");
    let top = 0;
    let gate = run.gate;
    while (!run.over && clock < 600) {
      clock += TICK;
      if (run.gate !== gate) {
        gate = run.gate;
        if (gate && !gate.open && run.step > 0 && run.gapIndex === 0)
          run.things.push(thingOf("rocket", run.lane, run.dist + 5));
      }
      const before = events.length;
      if (gate?.open) run.steer(gate.words.indexOf(gate.right));
      run.tick(TICK);
      if (run.rocket) top = Math.max(top, run.speed);
      for (const { type } of events.slice(before)) {
        if (type === "words") shown = clock;
        if (type === "gate") times.push(clock - shown);
        if (type === "hit") expect(run.step).toBe(0);
      }
      run.lives = LIVES;
    }
    expect(count("smash")).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(16.5 * 1.4);
    expect(Math.min(...times)).toBeGreaterThan(4.45);
  });

  it("a magnet brings the coins of every lane until the next phrase is over", () => {
    const { run } = way({}, ["magnet", 1, 3], ["coin", 0, 8], ["coin", 2, 9, { height: 4 }]);
    go(run, 12);
    expect(run.coins).toBe(2);
    run.gate = track().run.gate;
    if (run.gate) Object.assign(run.gate, { at: run.dist + 60, shownFrom: run.dist + 5 });
    const { phrase } = run;
    answer(run, true);
    while (run.phrase === phrase) answer(run, true);
    expect(run.magnet).toBe(1);
    const next = run.phrase;
    while (run.phrase === next) answer(run, true);
    expect(run.magnet).toBe(0);
  });

  it("a crash without lives costs coins and the streak, never below zero", () => {
    const { run } = way({ threeLives: false }, ["j", 1, 5], ["j", 1, 50]);
    run.coins = 7;
    run.chain = 4;
    go(run, 10);
    expect([run.coins, run.chain, run.over]).toEqual([2, 0, false]);
    go(run, 50);
    expect(run.coins).toBe(0);
  });

  it("a wrong word without lives costs coins and the streak, never those of a finished phrase", () => {
    const { run } = track({ threeLives: false }, "A1");
    const { phrase } = run;
    while (run.phrase === phrase) answer(run, true);
    const banked = run.coins;
    expect(banked).toBeGreaterThan(0);
    toWords(run);
    run.coins = banked + 3;
    answer(run, false);
    expect([run.coins, run.chain, run.over]).toEqual([banked, 0, false]);
    run.coins = banked + 30;
    answer(run, false);
    expect(run.coins).toBe(banked + 25);
  });

  it("with three lives neither costs a coin, and a crash leaves the streak", () => {
    const { run } = way({}, ["j", 1, 5]);
    run.coins = 7;
    run.chain = 4;
    go(run, 10);
    expect([run.coins, run.chain, run.lives]).toEqual([7, 4, LIVES - 1]);
  });

  it("a shield keeps the coins and the streak in a crash without lives", () => {
    const { run } = way({ threeLives: false, shield: true }, ["j", 1, 5]);
    run.coins = 7;
    run.chain = 4;
    go(run, 10);
    expect([run.coins, run.chain, run.shield]).toEqual([7, 4, false]);
  });

  it("a shield takes one crash and is spent only then", () => {
    const { run, events } = way({ shield: true }, ["j", 1, 5], ["j", 1, 50]);
    go(run, 10);
    expect([run.lives, run.shield]).toEqual([LIVES, false]);
    expect(events).toContainEqual({ type: "saved", by: "shield", own: true });
    go(run, 50);
    expect(run.lives).toBe(LIVES - 1);
  });

  it("a shield found on the way is not taken from the bag", () => {
    const { run, events } = way({}, ["shield", 1, 5], ["j", 1, 12]);
    go(run, 20);
    expect(run.lives).toBe(LIVES);
    expect(events).toContainEqual({ type: "saved", by: "shield", own: false });
  });

  it("a shield does not take a wrong word", () => {
    const { run } = track({ shield: true });
    answer(run, false);
    expect([run.lives, run.shield]).toEqual([LIVES - 1, true]);
  });

  it("a spare life goes on once after the last one is lost", () => {
    const { run, events, count } = track({ spare: true });
    for (let i = 0; i < LIVES; i += 1) answer(run, false);
    expect([run.over, run.lives, run.spare]).toEqual([false, 1, false]);
    expect(events).toContainEqual({ type: "saved", by: "life", own: true });
    answer(run, false);
    expect(run.over).toBe(true);
    expect(count("saved")).toBe(1);
  });

  it("a heart gives back a life, up to all of them", () => {
    const { run } = way({}, ["heart", 1, 3], ["heart", 1, 6]);
    run.lives = LIVES - 1;
    go(run, 10);
    expect(run.lives).toBe(LIVES);
  });

  it("a hint takes one wrong word off the gate, once, and only while the words are shown", () => {
    const { run } = track();
    expect(run.hint()).toBe(false);
    toWords(run);
    expect(run.hint()).toBe(true);
    expect(run.gate?.words.filter((word) => word === "")).toHaveLength(1);
    expect(run.gate?.words).toContain(run.gate?.right);
    expect(run.hint()).toBe(false);
  });

  it("a dash is sooner at the gate and doubles the coins of a right word", () => {
    const gateTime = (dash: boolean) => {
      const { run, count } = track();
      toWords(run);
      const { gate } = run;
      if (gate) run.steer(gate.words.indexOf(gate.right));
      let seconds = 0;
      while (run.gate === gate) {
        if (dash && seconds > 1) run.jump();
        run.tick(TICK);
        seconds += TICK;
      }
      return { seconds, coins: run.coins, dashes: count("dash") };
    };
    const [walked, dashed] = [gateTime(false), gateTime(true)];
    expect(dashed.dashes).toBe(1);
    expect(dashed.seconds).toBeLessThan(walked.seconds - 1.2);
    expect(dashed.coins).toBe(walked.coins * 2);
  });

  it("a late jump over the last obstacle is not a dash", () => {
    const { run, count } = track();
    toWords(run);
    for (let i = 0; i < 40; i += 1) run.tick(TICK);
    run.jump();
    expect([count("dash"), count("jump")]).toEqual([0, 1]);
  });

  it("a dash takes nothing from the time for the next word", () => {
    let clock = 0;
    let shown = 0;
    const { run, events } = track({ random: dice(3) }, "C1");
    while (!run.over && clock < 600) {
      clock += TICK;
      run.things = [];
      const { gate } = run;
      // Every other gate is dashed to; the ones after it are timed.
      const dash = run.gates % 2 === 0;
      if (gate?.open) run.steer(gate.words.indexOf(gate.right));
      if (gate?.open && dash && !gate.dashed && clock - shown > 0.7) run.jump();
      const before = events.length;
      run.tick(TICK);
      for (const event of events.slice(before)) {
        if (event.type === "words") shown = clock;
        if (event.type === "gate" && !event.gate.dashed) expect(clock - shown).toBeGreaterThan(4.45);
      }
    }
    expect(run.solved).toBe(12);
  });

  it("right words in a row make a coin worth more, a wrong one begins again", () => {
    const { run } = track();
    const worth = Array.from({ length: 7 }, () => {
      answer(run, true);
      return run.worth;
    });
    expect(worth).toEqual([1, 1, 2, 2, 2, 3, 3]);
    answer(run, false);
    expect(run.worth).toBe(1);
  });

  it("the letters of a word already met come one by one, and the whole word brings coins", () => {
    for (const level of RUN_LEVELS) {
      const { run, events } = track({ random: dice(21) }, level);
      const first = run.phrases.slice(0, 4).flatMap(({ parts }) => parts.filter((part) => typeof part !== "string"));
      let read = "";
      let before = 0;
      while (!run.over) {
        const letters = run.things.filter(({ kind }) => kind === "letter");
        expect(letters.length).toBeLessThan(2);
        // Every letter is caught: only their order matters here.
        run.things = letters;
        for (const letter of letters) run.magnet = letter.taken ? run.magnet : 1;
        const { gate } = run;
        if (gate?.open) run.steer(gate.words.indexOf(gate.right));
        const count = events.length;
        before = run.coins;
        run.tick(TICK);
        for (const event of events.slice(count)) {
          if (event.type === "letter") read += event.thing.letter;
          if (event.type === "word") expect(run.coins - before).toBe(HUNT_COINS);
        }
      }
      expect(events).toContainEqual({ type: "word", word: read });
      expect(first.map((words) => words[0]?.toLowerCase())).toContain(read);
    }
  });

  it("a missed word is the one to gather", () => {
    const { run } = track({ random: dice(4) }, "A1");
    answer(run, false);
    const missed = [...run.missed.values()].flatMap(({ parts }) =>
      parts.flatMap((part) => (typeof part === "string" ? [] : [part[0].toLowerCase()])),
    );
    while (run.step === 0) answer(run, true);
    expect(missed.some((word) => /^[a-z]{3,6}$/.test(word))).toBe(true);
    expect(missed).toContain(run.hunt?.word);
  });
});
