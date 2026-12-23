/**
 * Spec — what a child repeats, and when:
 *
 * 1. A missed thing comes back in the next lesson; a well-known one waits longer after every good lesson.
 * 2. One miss sends a thing back to the beginning.
 */
import { describe, expect, it } from "vitest";
import { type KidsKnowledge, remember, toRepeat } from "./kids-memory";

describe("toRepeat", () => {
  it("puts what was missed before what is known", () => {
    expect(toRepeat({ cat: { good: 3, at: 4 }, dog: { good: 0, at: 4 } }, 5)).toEqual(["dog", "cat"]);
  });

  it("brings a known thing back once its time has come", () => {
    // cat waited 10 lessons of its 8, dog 1 of its 2.
    expect(toRepeat({ dog: { good: 1, at: 9 }, cat: { good: 3, at: 0 } }, 10)).toEqual(["cat", "dog"]);
  });
});

describe("remember", () => {
  const known: KidsKnowledge = { cat: { good: 2, at: 1 }, dog: { good: 2, at: 1 }, fish: { good: 1, at: 0 } };

  it("counts a clean lesson, forgets the count after a miss and leaves the rest alone", () => {
    const played = new Map([
      ["cat", true],
      ["dog", false],
      ["sun", true],
    ]);
    expect(remember(known, played, 7)).toEqual({
      cat: { good: 3, at: 7 },
      dog: { good: 0, at: 7 },
      fish: { good: 1, at: 0 },
      sun: { good: 1, at: 7 },
    });
  });
});
