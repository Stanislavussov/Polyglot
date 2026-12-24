/**
 * Spec — what a child repeats, and when:
 *
 * 1. A new thing comes back the next day, then after longer and longer waits, counted in days, not lessons.
 * 2. Playing it again before its time does not make it wait longer.
 * 3. A miss brings it back the next day and costs one step, not all of them.
 * 4. A day begins at the child's own midnight.
 */
import { describe, expect, it } from "vitest";
import { dayOf, type KidsKnowledge, remember, toRepeat } from "./kids-memory";

const clean = (id: string) => new Map([[id, true]]);

describe("toRepeat", () => {
  it("brings only what is due, the weakest first, then the longest overdue", () => {
    const known = {
      cat: { good: 3, due: 5 },
      dog: { good: 0, due: 5 },
      fish: { good: 3, due: 2 },
      sun: { good: 0, due: 6 },
    };
    expect(toRepeat(known, 5)).toEqual(["dog", "fish", "cat"]);
  });
});

describe("remember", () => {
  it("asks for a new thing the next day, then after 3, 7, 16 and 35 days", () => {
    let knowledge: KidsKnowledge = {};
    let day = 100;
    const waits: number[] = [];
    for (let time = 0; time < 6; time += 1) {
      knowledge = remember(knowledge, clean("cat"), day);
      const due = knowledge.cat?.due ?? 0;
      waits.push(due - day);
      day = due;
    }
    expect(waits).toEqual([1, 3, 7, 16, 35, 35]);
  });

  it("does not take five lessons in one evening for five days", () => {
    const once = remember({}, clean("cat"), 100);
    expect(remember(once, clean("cat"), 100)).toEqual(once);
  });

  it("takes one step back after a miss and leaves the rest alone", () => {
    const known: KidsKnowledge = { cat: { good: 4, due: 100 }, dog: { good: 1, due: 90 } };
    const after = remember(
      known,
      new Map([
        ["cat", false],
        ["sun", false],
      ]),
      100,
    );
    expect(after).toEqual({ cat: { good: 3, due: 101 }, dog: { good: 1, due: 90 }, sun: { good: 0, due: 101 } });
  });
});

describe("dayOf", () => {
  it("changes at midnight where the child is", () => {
    const evening = dayOf(new Date(2026, 11, 24, 23, 59));
    expect(dayOf(new Date(2026, 11, 24, 0, 1))).toBe(evening);
    expect(dayOf(new Date(2026, 11, 25, 0, 1))).toBe(evening + 1);
  });
});
