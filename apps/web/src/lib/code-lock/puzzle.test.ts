import { describe, expect, it } from "vitest";
import { type Clue, holds } from "./clues";
import { codesFor, LEVEL_KINDS, LOCK_LEVELS, MAX_CLUES, MIN_CLUES, makeLock } from "./puzzle";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const GAMES = 150;
const locksOf = (level: (typeof LOCK_LEVELS)[number]) => {
  const random = seeded(7);
  return Array.from({ length: GAMES }, () => makeLock(level, random));
};

describe("holds", () => {
  const cases: [Clue, string, string][] = [
    [{ kind: "is", place: 1, digit: 4 }, "142", "412"],
    [{ kind: "has", digit: 4 }, "142", "152"],
    [{ kind: "hasNot", digit: 4 }, "152", "142"],
    [{ kind: "sum", total: 7 }, "142", "143"],
    [{ kind: "parity", place: 0, even: true }, "211", "122"],
    [{ kind: "pair", end: "first", value: 47 }, "471", "147"],
    [{ kind: "pair", end: "last", value: 47 }, "147", "471"],
    [{ kind: "compare", place: 0, than: 2, greater: true }, "503", "305"],
    [{ kind: "compare", place: 0, than: 2, greater: false }, "305", "303"],
    [{ kind: "twice", place: 0, than: 2 }, "804", "408"],
    [{ kind: "more", place: 0, than: 1, by: 3 }, "740", "470"],
    [{ kind: "same", place: 0, than: 2 }, "343", "334"],
    [{ kind: "either", place: 1, digits: [3, 7] }, "070", "307"],
    [{ kind: "neither", place: 1, digits: [3, 7] }, "307", "070"],
    [{ kind: "range", place: 0, above: 2, below: 6 }, "500", "600"],
    [{ kind: "largest", place: 2 }, "128", "188"],
    [{ kind: "onlyParity", even: true }, "123", "223"],
    [{ kind: "different" }, "123", "121"],
  ];
  it.each(cases)("%o fits %s and not %s", (clue, right, wrong) => {
    expect(holds(clue, [...right].map(Number))).toBe(true);
    expect(holds(clue, [...wrong].map(Number))).toBe(false);
  });
});

describe.each(LOCK_LEVELS)("a lock of the %s level", (level) => {
  const locks = locksOf(level);
  const { own, also } = LEVEL_KINDS[level];

  it("has exactly one code that fits every clue", () => {
    for (const { code, clues } of locks) expect(codesFor(clues)).toEqual([code]);
  });

  it("has no clue one could leave unread", () => {
    for (const { clues } of locks) {
      for (const clue of clues) expect(codesFor(clues.filter((kept) => kept !== clue)).length).toBeGreaterThan(1);
    }
  });

  it("is short, begins with a clue that narrows the search and keeps to its level", () => {
    for (const { clues } of locks) {
      expect(clues.length).toBeGreaterThanOrEqual(MIN_CLUES);
      expect(clues.length).toBeLessThanOrEqual(MAX_CLUES);
      expect(codesFor(clues.slice(0, 1)).length).toBeLessThanOrEqual(100);
      expect(clues.every((clue) => [...own, ...also].includes(clue.kind))).toBe(true);
      expect(clues.filter((clue) => own.includes(clue.kind)).length).toBeGreaterThanOrEqual(2);
    }
  });

  it("meets every kind of clue the level is about", () => {
    const met = new Set(locks.flatMap(({ clues }) => clues.map((clue) => clue.kind)));
    expect(own.filter((kind) => !met.has(kind))).toEqual([]);
  });

  it("is made at once, not after a long search", () => {
    let calls = 0;
    const random = seeded(3);
    for (let i = 0; i < GAMES; i++) {
      makeLock(level, () => {
        calls++;
        return random();
      });
    }
    // One try draws about a hundred numbers.
    expect(calls / GAMES).toBeLessThan(10_000);
  });
});
