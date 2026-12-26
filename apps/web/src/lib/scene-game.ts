import type { SceneGame } from "./types";

/** What is marked on the board once this is pressed: a backpack put aside, a house or a day chosen, one kind of each good. */
export function pressed(game: SceneGame, marks: readonly number[], index: number): number[] {
  if (marks.includes(index)) return marks.filter((mark) => mark !== index);
  if (game.kind === "shelf") return [...marks, index];
  if (game.kind === "stall") return [...marks.filter((mark) => mark >> 1 !== index >> 1), index];
  return [index];
}

/** The answer the board now stands for; null: none yet, or one already found wrong. */
export function answerOf(game: SceneGame, marks: readonly number[], tried: readonly number[]): number | null {
  let answer: number | undefined;
  if (game.kind === "shelf") {
    const left = game.things.flatMap((_, index) => (marks.includes(index) || tried.includes(index) ? [] : [index]));
    if (left.length === 1) [answer] = left;
  } else if (game.kind === "stall") {
    // As core numbers the baskets: a bit for each good.
    if (marks.length === game.goods.length)
      answer = marks.reduce((basket, mark) => basket | ((mark & 1) << (mark >> 1)), 0);
  } else [answer] = marks;
  return answer === undefined || tried.includes(answer) ? null : answer;
}
