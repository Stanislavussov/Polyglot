import type { DailyWordRow } from "../../ports/word-of-day.repository.js";
import { A1_DAYS } from "./levels/a1.js";
import { A2_DAYS } from "./levels/a2.js";
import { B1_DAYS } from "./levels/b1.js";
import { B2_DAYS } from "./levels/b2.js";
import { C1_DAYS } from "./levels/c1.js";
import { C2_DAYS } from "./levels/c2.js";

/** The order of the language cells in every `levels/*.ts` row. */
const LANGUAGES = ["en", "ru", "uk", "cs", "pl", "de", "fr", "es", "it", "pt", "kk"] as const;

const LEVEL_ROWS: Record<string, string> = {
  A1: A1_DAYS,
  A2: A2_DAYS,
  B1: B1_DAYS,
  B2: B2_DAYS,
  C1: C1_DAYS,
  C2: C2_DAYS,
};

export const DAILY_WORDS_PER_LEVEL = 60;

// The files list words by topic; a stride that shares no divisor with 60 keeps a week from being all family or all food.
const STRIDE = 17;

/** What the deploy's seed writes to `daily_words`; the app itself reads only the table. */
export function dailyWordRows(): DailyWordRow[] {
  return Object.entries(LEVEL_ROWS).flatMap(([level, rows]) =>
    rows
      .trim()
      .split("\n")
      .map((row, index) => {
        const cells = row.split("|");
        return {
          level,
          position: (index * STRIDE) % DAILY_WORDS_PER_LEVEL,
          texts: Object.fromEntries(LANGUAGES.map((lang, i) => [lang, cells[i] ?? ""])),
        };
      }),
  );
}

export const isDailyWordLevel = (level: string): boolean => Object.hasOwn(LEVEL_ROWS, level);
