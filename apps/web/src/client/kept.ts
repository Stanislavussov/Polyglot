import type { DeviceStorage } from "./ports";

/** Something of a screen kept on this device as JSON; null when there is none or it cannot be read. */
export function readKept<T>(storage: DeviceStorage, key: string): T | null {
  try {
    return JSON.parse(storage.get(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

/** A full or blocked storage loses only the way back to it. */
export function keep(storage: DeviceStorage, key: string, value: unknown): void {
  storage.set(key, JSON.stringify(value));
}

/** The learner's own day, for what is only good until midnight. */
export function dayKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}
