import type { CustomsItem, CustomsLevel } from "./session.js";
import { EN_RU_B1, EN_RU_B2, EN_RU_C1 } from "./sets/en-ru.js";

export type Passport = Omit<CustomsItem, "entryId">;

const SETS: Record<string, Record<CustomsLevel, string>> = {
  "en-ru": { B1: EN_RU_B1, B2: EN_RU_B2, C1: EN_RU_C1 },
};

/** The ready-made passports of a level, or none when nobody wrote them for this pair of languages. */
export function passports(level: CustomsLevel, learningLang: string, nativeLang: string): Passport[] {
  const rows = SETS[`${learningLang}-${nativeLang}`]?.[level];
  if (!rows) return [];
  return rows
    .trim()
    .split("\n")
    .map((row) => {
      const [id, meaning, example, line, text, note] = row.split("|") as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      const forged = line === "meaning" || line === "example" ? { line, text } : null;
      return { id, meaning, example, forged, note } as Passport;
    });
}
