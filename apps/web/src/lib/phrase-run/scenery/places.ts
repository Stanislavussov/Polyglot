import { COUNTRIES, type Country } from "./countries";
import { NATURE, type Nature } from "./nature";

export type ScenePlace = Country | Nature;
export const isNature = (place: ScenePlace): place is Nature => "side" in place;

/** A city of a language the learner studies, then two views of nature; several languages take turns. */
export function placeAt(index: number, languages: readonly string[]): ScenePlace {
  const round = Math.floor(index / 3);
  const cities = COUNTRIES.filter(({ id }) => languages.includes(id));
  if (index % 3 === 0 && cities.length > 0) return cities[round % cities.length] as Country;
  return NATURE[(index - round - 1 + NATURE.length) % NATURE.length] as Nature;
}
