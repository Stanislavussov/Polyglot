import type { TEAM_REWARDS } from "@polyglot/core/rewards";

type TeamStep = (typeof TEAM_REWARDS)[number]["days"];

/** Each step of the team's days in a row adds places; the ones before stay. */
const PLACES = {
  5: ["city", "peaks", "forest", "harbour"],
  14: ["volcano", "canyon", "fjord", "castle"],
  30: ["moon", "saturn", "aurora", "launch"],
} as const satisfies Record<TeamStep, readonly string[]>;

export type Place = (typeof PLACES)[TeamStep][number];
export type Light = "dawn" | "day" | "dusk" | "night";

/** What passes by in the sky. Five of them and 4, 8 or 12 places, so a pair comes back after 20 days at the soonest. */
const PASSERS_BY = ["birds", "clouds", "balloon", "plane", "snow"] as const;
export type PasserBy = (typeof PASSERS_BY)[number];

const ALWAYS_NIGHT: readonly Place[] = ["moon", "saturn", "aurora", "launch"];

export interface Cover {
  place: Place;
  light: Light;
  passerBy: PasserBy;
}

export function placesFor(teamDays: number): readonly Place[] {
  return Object.entries(PLACES).flatMap(([days, places]) => (teamDays >= Number(days) ? places : []));
}

function lightAt(hour: number): Light {
  if (hour < 5 || hour >= 22) return "night";
  if (hour < 9) return "dawn";
  return hour < 18 ? "day" : "dusk";
}

/** A new place every day, every place once before any comes back, the same for all members; its light follows the learner's own clock. */
export function coverFor(teamDays: number, sharedId: number, now: Date): Cover | null {
  const places = placesFor(teamDays);
  const day = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  const place = places[(day + sharedId) % places.length];
  const passerBy = PASSERS_BY[day % PASSERS_BY.length];
  if (!place || !passerBy) return null;
  return { place, passerBy, light: ALWAYS_NIGHT.includes(place) ? "night" : lightAt(now.getHours()) };
}
