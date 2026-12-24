import { isPhrase, type SnakeItem } from "./items.js";

/** The first boards of a game only let the learner feel it: short words, no diagonal steps, no wrong tiles. */
export const WARM_UP_WORDS = 3;

/**
 * Opens with the shortest single words, an article counted in, the learner's own before ready-made ones. Within the opening and after it
 * words stay in the order they were dealt, so due and not yet played ones still come first.
 */
export function easeIn<T extends Pick<SnakeItem, "answer" | "entryId">>(items: readonly T[]): T[] {
  const easiest = items
    .filter((item) => !isPhrase(item.answer))
    .sort((a, b) => Number(a.entryId === null) - Number(b.entryId === null) || a.answer.length - b.answer.length)
    .slice(0, WARM_UP_WORDS);
  return [...items.filter((item) => easiest.includes(item)), ...items.filter((item) => !easiest.includes(item))];
}
