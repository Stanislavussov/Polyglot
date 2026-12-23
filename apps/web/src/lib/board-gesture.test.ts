/**
 * Spec — one finger, two meanings on a letter board:
 *
 * 1. A quick move up or down scrolls the page and never touches the word.
 * 2. A move after a short hold spells, in any direction; a sideways move spells at once.
 * 3. A finger that has barely moved and barely waited is not decided yet.
 */
import { describe, expect, it } from "vitest";
import { boardGesture, HOLD_MS } from "./board-gesture";

describe("boardGesture", () => {
  it.each([
    ["a quick flick up", 2, -20, 40, "scroll"],
    ["a quick flick down, a little askew", 9, 16, 60, "scroll"],
    ["the same move after a hold", 2, -20, HOLD_MS, "draw"],
    ["a hold with no move", 0, 0, HOLD_MS, "draw"],
    ["a quick move sideways", 20, 3, 30, "draw"],
    ["a trembling finger", 3, -4, 50, "wait"],
  ])("%s", (_, dx, dy, held, expected) => {
    expect(boardGesture(dx, dy, held)).toBe(expected);
  });
});
