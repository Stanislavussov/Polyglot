import { randomUUID } from "node:crypto";
import type { FriendNewsPort } from "@polyglot/core";

export interface FriendNews extends FriendNewsPort {
  /** Another value than last time = something changed since. */
  stampOf(learnerId: number): string;
}

/**
 * Open pages ask for the stamp every few seconds, so it lives in this process's memory: asking the database would keep
 * Neon awake for as long as anyone has the site open. A restart changes every stamp, so nothing is missed over a deploy.
 * A second web-api would need a shared store here.
 */
export function createFriendNews(): FriendNews {
  const run = randomUUID();
  const changes = new Map<number, number>();
  return {
    changed: (learnerId) => void changes.set(learnerId, (changes.get(learnerId) ?? 0) + 1),
    stampOf: (learnerId) => `${run}.${changes.get(learnerId) ?? 0}`,
  };
}
