export const TOPICS_AT_ONCE = 6;

/** The nth handful of topics, going round: the last one is filled up from the start, so the page keeps its height. */
export function dealt<T>(topics: readonly T[], deal: number): T[] {
  if (topics.length <= TOPICS_AT_ONCE) return [...topics];
  const start = deal * TOPICS_AT_ONCE;
  return Array.from({ length: TOPICS_AT_ONCE }, (_, i) => topics[(start + i) % topics.length] as T);
}
