import { type AccessId, defaultGroup, type FeatureState, GROUPED_FEATURE_IDS } from "@polyglot/core/paid-features";
import { shallowRef } from "vue";

const CACHE_KEY = "web.triedOut";
const TRIED_OUT = GROUPED_FEATURE_IDS.filter((id) => defaultGroup(id) !== "free");

const seen = shallowRef<ReadonlySet<string>>(new Set());

export const isTriedOut = (id: AccessId): boolean => TRIED_OUT.some((triedOut) => triedOut === id);

/** Whether this learner was offered it on the last visit: a tile that comes with the answer pushes down all below it. */
export const wasOffered = (id: AccessId): boolean => seen.value.has(id);

/** Before the first render. */
export function restoreTriedOut(): void {
  try {
    const cached: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "[]");
    if (Array.isArray(cached)) seen.value = new Set(cached);
  } catch {
    // Storage off or unreadable: the tiles wait for the server.
  }
}

export function rememberTriedOut(access: Partial<Record<AccessId, FeatureState>>): void {
  const offered = TRIED_OUT.filter((id) => (access[id] ?? "off") !== "off");
  seen.value = new Set(offered);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(offered));
  } catch {
    // Storage off: the next visit waits for the server.
  }
}
