import { randomActivity } from "../lib/random-activity";
import type { Access } from "./access";
import type { TodayStorage } from "./ports";

const LAST_KEY = "web.path.random";

/** Something to go on with after the day's plan. */
export interface RandomActivity {
  /** Drawn once a visit: the address must not change under the finger. The next visit draws another. */
  of: (lang: string, scene: string | null) => string;
  opened: (href: string) => void;
}

export function createRandomActivity({
  access,
  today,
}: {
  access: Pick<Access, "of">;
  today: TodayStorage;
}): RandomActivity {
  const chance = Math.random();
  const last = today.read<string>(LAST_KEY);
  return {
    of: (lang, scene) => randomActivity({ lang, scene, access: access.of, last }, chance),
    opened: (href) => today.write(LAST_KEY, href),
  };
}
