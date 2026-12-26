import { keptToday } from "./kept-today";
import { ACTIVITY_GROUPS, activityGroups, games, type LearnFeatures, type LearnMode } from "./learn-modes";

export interface Draw {
  /** Of the plan: what is in English alone comes up only there. */
  lang: string;
  /** The address of the day's scene, when the plan has one. */
  scene: string | null;
  access: LearnFeatures["access"];
  /** The address opened by the last draw. */
  last: string | null;
}

/** Shelves of the learner's own, which may be empty: nothing begins there by itself. */
const SHELVES: ReadonlySet<LearnMode["page"]> = new Set(["mistakes", "videos", "articles"]);
const PICK = ACTIVITY_GROUPS[0].modes[0].href;

/** Something to go on with after the day's plan, of all that this learner may open. `chance` is from 0 up to 1. */
export function randomActivity({ lang, scene, access, last }: Draw, chance: number): string {
  // A locked one would open the prices: not what a learner asks for here.
  const features: LearnFeatures = { english: lang === "en", access: (page) => (access(page) === "ok" ? "ok" : "off") };
  const activities = activityGroups(features).flatMap(({ key, modes }) => (key === "kids" ? [] : modes));
  const all = [...games(features), ...activities].filter(({ page }) => !SHELVES.has(page)).map(({ href }) => href);
  if (scene) all.push(scene);
  const others = all.filter((href) => href !== last);
  const from = others.length > 0 ? others : all;
  return from[Math.floor(chance * from.length)] ?? PICK;
}

export const lastRandom = keptToday<string>("web.path.random");
