/** How well a child knows one thing. */
export interface KidsKnown {
  /** Days it was found at the first try when its time had come, less one for every miss. */
  good: number;
  /** The day it is to be asked again, as `dayOf` counts. */
  due: number;
}

export type KidsKnowledge = Readonly<Record<string, KidsKnown>>;

/** Days until a thing comes back after its first, second… good day; after a miss it is the next one. In days, not lessons: five lessons in a row are one evening to a memory. */
const COMES_BACK_AFTER = [1, 3, 7, 16, 35];

/** The calendar day where the child is, so "tomorrow" begins at their midnight. */
export const dayOf = (now: Date): number => Math.floor((now.getTime() / 60_000 - now.getTimezoneOffset()) / 1440);

/** What it is time to repeat, the weakest first, then what has waited longest. */
export function toRepeat(knowledge: KidsKnowledge, day: number): string[] {
  return Object.entries(knowledge)
    .filter(([, { due }]) => due <= day)
    .sort(([, a], [, b]) => a.good - b.good || a.due - b.due)
    .map(([id]) => id);
}

/** `played`: everything met or asked for in the lesson, and whether it went without a miss. */
export function remember(knowledge: KidsKnowledge, played: ReadonlyMap<string, boolean>, day: number): KidsKnowledge {
  const after = { ...knowledge };
  for (const [id, clean] of played) {
    const known = knowledge[id];
    // Found again before its time: nice, but it says nothing about remembering longer.
    if (clean && known && known.due > day) continue;
    // One step back, not to the start: a slip of a small finger must not undo weeks and bury the child in repeats.
    const good = Math.max(0, (known?.good ?? 0) + (clean ? 1 : -1));
    const wait = clean ? (COMES_BACK_AFTER[Math.min(good, COMES_BACK_AFTER.length) - 1] as number) : 1;
    after[id] = { good, due: day + wait };
  }
  return after;
}
