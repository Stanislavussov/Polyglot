import { randomUUID } from "node:crypto";
import type { FriendNewsPort } from "@polyglot/core";

export interface FriendNews extends FriendNewsPort {
  /** Another value than last time = something changed since. */
  stampOf(learnerId: number): string;
  /** Calls `onChange` until the returned function is called. */
  listen(learnerId: number, onChange: () => void): () => void;
  /** Pages the learner has on a screen right now. */
  openPages(learnerId: number): number;
}

/**
 * Open pages are told from this process's memory: asking the database would keep Neon awake for as long as anyone has
 * the site open. A restart changes every stamp, so nothing is missed over a deploy.
 * A second web-api would need a shared store here.
 */
export function createFriendNews(): FriendNews {
  const run = randomUUID();
  const changes = new Map<number, number>();
  const listeners = new Map<number, Set<() => void>>();
  return {
    changed(learnerId) {
      changes.set(learnerId, (changes.get(learnerId) ?? 0) + 1);
      for (const onChange of listeners.get(learnerId) ?? []) onChange();
    },
    stampOf: (learnerId) => `${run}.${changes.get(learnerId) ?? 0}`,
    listen(learnerId, onChange) {
      const pages = listeners.get(learnerId) ?? new Set();
      listeners.set(learnerId, pages.add(onChange));
      return () => {
        pages.delete(onChange);
        if (pages.size === 0 && listeners.get(learnerId) === pages) listeners.delete(learnerId);
      };
    },
    openPages: (learnerId) => listeners.get(learnerId)?.size ?? 0,
  };
}
