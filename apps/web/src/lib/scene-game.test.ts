/**
 * Spec — the board of a scene with a riddle:
 * 1. On the shelf a press puts aside or takes back; the only one left is the answer, and a refused one is never left.
 * 2. On the map, in the flat and in the week a press chooses one, and chooses another instead.
 * 3. At the stall one kind of each good is chosen; the answer is there once every good has its kind.
 * 4. What was found wrong is no answer.
 */
import { describe, expect, it } from "vitest";
import { answerOf, pressed } from "./scene-game";
import type { SceneGame } from "./types";

const base = { how: "", give: "", secrets: 2, answers: [] };
const thing = { color: "", size: "", detail: "", inside: "" };
const play = (game: SceneGame, presses: number[], tried: number[] = []) =>
  answerOf(
    game,
    presses.reduce<number[]>((marks, index) => pressed(game, marks, index), []),
    tried,
  );

describe("the board", () => {
  it("leaves one backpack on the shelf", () => {
    const shelf: SceneGame = { ...base, kind: "shelf", things: [thing, thing, thing] };
    expect(play(shelf, [0])).toBeNull();
    expect(play(shelf, [0, 2])).toBe(1);
    expect(play(shelf, [0, 2, 0])).toBeNull();
    expect(play(shelf, [0], [1])).toBe(2);
    expect(play(shelf, [0, 2], [1])).toBeNull();
  });

  it("chooses one place at a time", () => {
    const map: SceneGame = { ...base, kind: "map", start: "" };
    expect([play(map, []), play(map, [3, 5]), play(map, [3, 3]), play(map, [5], [5])]).toEqual([null, 5, null, null]);
  });

  it("fills a basket with one of each", () => {
    const stall: SceneGame = {
      ...base,
      kind: "stall",
      goods: [
        ["a", "b"],
        ["c", "d"],
        ["e", "f"],
      ],
    };
    expect([play(stall, [0, 2]), play(stall, [0, 2, 4]), play(stall, [5, 0, 1, 2])]).toEqual([null, 0, 5]);
  });
});
