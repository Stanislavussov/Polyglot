/**
 * Spec — which memes a learner gets:
 *
 * 1. A round is three different memes, new ones first and in a new order each time; the famous come before the rest.
 * 2. Once all have been seen a round is still full: those seen longest ago come first.
 */
import { MEMES } from "@polyglot/core/memes";
import { describe, expect, it } from "vitest";
import { dealMemes } from "./memes";

const ids = MEMES.map(({ id }) => id);
const dealt = (seen: readonly string[], random = Math.random) => dealMemes(MEMES, seen, random).map(({ id }) => id);

describe("a round of memes", () => {
  it("is three different ones, new before old", () => {
    expect(new Set(dealt([])).size).toBe(3);
    const fresh = ids.at(-1) ?? "";
    expect(dealt(ids.slice(0, -1))).toEqual([fresh, ids[0], ids[1]]);
  });

  it("starts with the memes everybody knows", () => {
    const famous = new Set(MEMES.filter((meme) => meme.famous).map(({ id }) => id));
    expect(famous.size).toBeGreaterThan(10);
    expect(dealt([]).every((id) => famous.has(id))).toBe(true);
    expect(dealt([...famous]).some((id) => famous.has(id))).toBe(false);
  });

  it("does not begin with the same meme for everybody", () => {
    const from = (start: number) => {
      let at = start;
      return () => {
        at = (at * 31 + 7) % 101;
        return at / 101;
      };
    };
    expect(new Set([1, 5, 9, 40].map((start) => dealt([], from(start))[0])).size).toBeGreaterThan(1);
  });

  it("goes round again when all have been seen, the longest ago first", () => {
    const seen = [...ids].reverse();
    expect(dealt(seen)).toEqual(seen.slice(0, 3));
  });
});
