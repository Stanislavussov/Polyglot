export interface DealtWord {
  entryId: number | null;
  starterId?: string;
}

const wordKey = (word: DealtWord): string => (word.entryId === null ? `s:${word.starterId}` : `e:${word.entryId}`);

/** Takes one word per language in turn, each word once: the same concept asked in two languages is one word played twice. */
export function takeInTurn<T extends DealtWord>(perLanguage: readonly (readonly T[])[], count: number): T[] {
  const queues = perLanguage.map((words) => [...words]);
  const used = new Set<string>();
  const taken: T[] = [];
  while (taken.length < count && queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      let next = queue.shift();
      while (next && used.has(wordKey(next))) next = queue.shift();
      if (!next || taken.length >= count) continue;
      used.add(wordKey(next));
      taken.push(next);
    }
  }
  return taken;
}
