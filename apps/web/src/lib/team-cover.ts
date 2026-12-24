import type { TEAM_REWARDS } from "@polyglot/core/rewards";

type TeamStep = (typeof TEAM_REWARDS)[number]["days"];

/** Each step of the team's days in a row adds places; the ones before stay. */
const PLACES = {
  5: ["city", "peaks", "forest", "harbour"],
  14: ["volcano", "canyon", "fjord", "castle"],
  30: ["moon", "saturn", "aurora", "launch"],
} as const satisfies Record<TeamStep, readonly string[]>;

/** What a new team starts with: one quiet place, always the same, so the first step is seen to change something. */
const FIRST_PLACE = "hills";

export type Place = typeof FIRST_PLACE | (typeof PLACES)[TeamStep][number];
export type Light = "dawn" | "day" | "dusk" | "night";

/** What passes by in the sky. Five of them and 4, 8 or 12 places, so a pair comes back after 20 days at the soonest. */
const PASSERS_BY = ["birds", "clouds", "balloon", "plane", "snow"] as const;
export type PasserBy = (typeof PASSERS_BY)[number];

const ALWAYS_NIGHT: readonly Place[] = ["moon", "saturn", "aurora", "launch"];

export interface Cover {
  place: Place;
  light: Light;
  passerBy: PasserBy | null;
}

export function placesFor(teamDays: number): readonly Place[] {
  const earned = Object.entries(PLACES).flatMap(([days, places]) => (teamDays >= Number(days) ? places : []));
  return earned.length > 0 ? earned : [FIRST_PLACE];
}

function lightAt(hour: number): Light {
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 9) return "dawn";
  return hour < 18 ? "day" : "dusk";
}

/** A new place every day, every place once before any comes back, the same for all members; its light follows the learner's own clock. */
export function coverFor(teamDays: number, sharedId: number, now: Date): Cover {
  const places = placesFor(teamDays);
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  const place = places[(day + sharedId) % places.length] ?? FIRST_PLACE;
  const passerBy = place === FIRST_PLACE ? null : (PASSERS_BY[day % PASSERS_BY.length] ?? null);
  return { place, passerBy, light: ALWAYS_NIGHT.includes(place) ? "night" : lightAt(now.getHours()) };
}
