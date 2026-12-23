/** How well a child knows one thing. */
export interface KidsKnown {
  /** Lessons in a row in which it was always found at the first try. */
  good: number;
  /** The lesson it was last played in, counted from 0. */
  at: number;
}

export type KidsKnowledge = Readonly<Record<string, KidsKnown>>;

/** Lessons until a thing comes back, by how many good ones it has behind it: a missed one is there in the next lesson. */
const COMES_BACK_AFTER = [1, 2, 4, 8, 16, 32];

const overdue = ({ good, at }: KidsKnown, lesson: number): number =>
  (lesson - at) / (COMES_BACK_AFTER[Math.min(good, COMES_BACK_AFTER.length - 1)] as number);

/** What to repeat in this lesson, the most forgotten first. */
export function toRepeat(knowledge: KidsKnowledge, lesson: number): string[] {
  return Object.entries(knowledge)
    .sort(([, a], [, b]) => overdue(b, lesson) - overdue(a, lesson) || a.good - b.good)
    .map(([id]) => id);
}

/** `played`: everything met or asked for in the lesson, and whether it went without a miss. */
export function remember(
  knowledge: KidsKnowledge,
  played: ReadonlyMap<string, boolean>,
  lesson: number,
): KidsKnowledge {
  const after = { ...knowledge };
  for (const [id, clean] of played) after[id] = { good: clean ? (knowledge[id]?.good ?? 0) + 1 : 0, at: lesson };
  return after;
}
