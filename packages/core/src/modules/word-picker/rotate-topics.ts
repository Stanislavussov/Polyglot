const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

/** FNV-1a: only has to scatter, and the same key must always land in the same place. */
function scatter(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  // The last characters barely reach the high bits on their own, and neighbouring ids would keep their order.
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/**
 * The order topics are offered in: never opened, then opened over a week ago, then this week's with the latest last.
 * Seeded by learner and day, so a reload shows the same topics and tomorrow brings others.
 */
export function rotateTopics<T extends { id: number }>(
  topics: readonly T[],
  lastOpened: ReadonlyMap<number, Date>,
  { userId, now = new Date() }: { userId: number; now?: Date },
): T[] {
  const day = now.toISOString().slice(0, 10);
  const place = (topic: T) => {
    const opened = lastOpened.get(topic.id)?.getTime();
    const recent = opened !== undefined && now.getTime() - opened < RECENT_MS;
    return {
      topic,
      group: opened === undefined ? 0 : recent ? 2 : 1,
      order: recent ? opened : scatter(`${userId}:${day}:${topic.id}`),
    };
  };
  return topics
    .map(place)
    .sort((a, b) => a.group - b.group || a.order - b.order)
    .map(({ topic }) => topic);
}
