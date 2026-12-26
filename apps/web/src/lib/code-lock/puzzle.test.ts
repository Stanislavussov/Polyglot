import { CLUES_PER_STORY, denied, STORIES, type Story } from "@polyglot/core/lock-books";
import { describe, expect, it } from "vitest";
import { type Clue, type ClueKind, holds } from "./clues";
import { codesFor, LEVEL_KINDS, LOCK_LEVELS, type LockLevel, MAX_CLUES, MIN_CLUES, makeGame, makeLock } from "./puzzle";
import { LEVEL_STARTS, RULES } from "./stories";

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    // `Math.imul`, because the plain product is too long for a number: rounded, it soon goes round in a small circle.
    state = (Math.imul(state, 1_103_515_245) + 12_345) & 0x7fff_ffff;
    return state / 2_147_483_648;
  };
}

const GAMES = 150;
const locksOf = (level: (typeof LOCK_LEVELS)[number]) => {
  const random = seeded(7);
  return Array.from({ length: GAMES }, () => makeLock("numbers", level, random));
};

describe("a story", () => {
  const all = STORIES.flatMap((story) => LOCK_LEVELS.map((level) => [story, level] as const));
  const made = (story: Story, level: LockLevel) => {
    const random = seeded(11);
    return Array.from({ length: 300 }, () => makeLock(story, level, random));
  };

  it.each(all)("%s, %s: every sentence is needed and together they leave one answer", (story, level) => {
    for (const { code, clues } of made(story, level)) {
      expect(codesFor(story, clues)).toEqual([code]);
      expect(clues.length).toBeGreaterThanOrEqual(3);
      expect(clues.length).toBeLessThanOrEqual(MAX_CLUES);
      for (const clue of clues) {
        expect(
          codesFor(
            story,
            clues.filter((kept) => kept !== clue),
          ).length,
        ).toBeGreaterThan(1);
      }
    }
  });

  it.each(all)("%s, %s: is told in many ways and uses every sentence of its level", (story, level) => {
    const locks = made(story, level);
    const told = new Set(locks.map(({ clues }) => JSON.stringify(clues)));
    expect(told.size).toBeGreaterThan(40);
    const ids = new Set(locks.flatMap(({ clues }) => clues.map((clue) => (clue.kind === "story" ? clue.id : -1))));
    const start = LEVEL_STARTS[level];
    const end = { easy: LEVEL_STARTS.medium, medium: LEVEL_STARTS.hard, hard: CLUES_PER_STORY }[level];
    const unused = Array.from({ length: end - start }, (_, i) => start + i).filter((id) => !ids.has(id));
    expect(unused).toEqual([]);
    expect([...ids].filter((id) => id >= end && !denied(id))).toEqual([]);
  });

  it("has a meaning for every sentence of its book", () => {
    for (const story of STORIES) expect(RULES[story]).toHaveLength(CLUES_PER_STORY);
  });
});

describe("a game", () => {
  const riddles = (told: readonly Story[], seed: number): Story[] =>
    makeGame("easy", told, seeded(seed)).flatMap(({ theme }) => (theme === "numbers" ? [] : [theme]));

  it("is four different riddles and one lock with digits", () => {
    const themes = makeGame("easy", [], seeded(5)).map(({ theme }) => theme);
    expect(themes).toHaveLength(5);
    expect(new Set(themes).size).toBe(5);
    expect(themes).toContain("numbers");
    expect(new Set([1, 2, 3].map((seed) => riddles([], seed).sort().join())).size).toBe(3);
  });

  it("tells what was not told yet, then what was told longest ago", () => {
    const told = [...STORIES].reverse();
    expect(riddles(told.slice(0, 8), 5).sort()).toEqual(told.slice(8).sort());
    expect(riddles(told.slice(0, 10), 5).sort()).toEqual([...told.slice(10), ...told.slice(0, 2)].sort());
    expect(riddles(told, 5).sort()).toEqual(told.slice(0, 4).sort());
  });
});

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

describe.each(LOCK_LEVELS)("a number lock of the %s level", (level) => {
  const locks = locksOf(level);
  const { own, also } = LEVEL_KINDS[level];

  it("has exactly one code that fits every clue", () => {
    for (const { code, clues } of locks) expect(codesFor("numbers", clues)).toEqual([code]);
  });

  it("has no clue one could leave unread", () => {
    for (const { clues } of locks) {
      for (const clue of clues)
        expect(
          codesFor(
            "numbers",
            clues.filter((kept) => kept !== clue),
          ).length,
        ).toBeGreaterThan(1);
    }
  });

  it("is short, begins with a clue that narrows the search and keeps to its level", () => {
    for (const { clues } of locks) {
      expect(clues.length).toBeGreaterThanOrEqual(MIN_CLUES);
      expect(clues.length).toBeLessThanOrEqual(MAX_CLUES);
      expect(codesFor("numbers", clues.slice(0, 1)).length).toBeLessThanOrEqual(100);
      expect(clues.every((clue) => [...own, ...also].includes(clue.kind as ClueKind))).toBe(true);
      expect(clues.filter((clue) => own.includes(clue.kind as ClueKind)).length).toBeGreaterThanOrEqual(2);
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
      makeLock("numbers", level, () => {
        calls++;
        return random();
      });
    }
    // One try draws about a hundred numbers.
    expect(calls / GAMES).toBeLessThan(10_000);
  });
});
