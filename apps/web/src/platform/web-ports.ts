import type { Ports } from "../client/ports";
import { api } from "../lib/api";
import { haptic } from "../lib/haptics";
import { keptToday } from "../lib/kept-today";
import { practiceStep } from "../lib/practice-log";

/** How the site does what the screens of `client/` ask for. A phone app has a file of its own like this one. */
export const webPorts: Ports = {
  reviewApi: api,
  haptics: { play: haptic },
  practiceLog: { step: practiceStep },
  clock: { now: () => performance.now() },
  today: {
    read: <T>(key: string) => keptToday<T>(key).read(),
    write: <T>(key: string, value: T) => keptToday<T>(key).write(value),
  },
};
