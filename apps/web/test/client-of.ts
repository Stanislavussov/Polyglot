import { type Client, createClient } from "../src/client/container";
import type { DeviceStorage, Ports } from "../src/client/ports";

/** The storage of a device, to be looked into: `kept.get(key)`. */
export function keptIn(kept: Map<string, string>): DeviceStorage {
  return {
    get: (key) => kept.get(key) ?? null,
    set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
  };
}

/** A device whose storage is closed: nothing is found and nothing is kept. */
export const CLOSED: DeviceStorage = { get: () => null, set: () => false };

/** The client of an app that has only these ports: the rest fails where a test touches it. */
export function clientOf(ports: Partial<Record<keyof Ports, object>>): Client {
  let last = 0;
  return createClient({
    haptics: { play: () => undefined },
    clock: { now: () => Date.now() },
    ids: { next: () => String(++last) },
    exclusive: { run: (_name: string, action: () => Promise<void>) => action() },
    texts: { english: {}, load: async () => ({}), speaks: () => undefined },
    presence: { here: () => true, follow: () => () => undefined, onReturn: () => () => undefined },
    serverPlan: { follow: () => undefined },
    ...ports,
  } as unknown as Ports);
}
