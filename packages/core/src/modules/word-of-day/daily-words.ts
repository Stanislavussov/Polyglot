import type { DailyWordRow } from "../../ports/word-of-day.repository.js";
import { A1_EXAMPLES } from "./examples/a1.js";
import { A2_EXAMPLES } from "./examples/a2.js";
import { B1_EXAMPLES } from "./examples/b1.js";
import { B2_EXAMPLES } from "./examples/b2.js";
import { C1_EXAMPLES } from "./examples/c1.js";
import { C2_EXAMPLES } from "./examples/c2.js";
import { A1_DAYS } from "./levels/a1.js";
import { A2_DAYS } from "./levels/a2.js";
import { B1_DAYS } from "./levels/b1.js";
import { B2_DAYS } from "./levels/b2.js";
import { C1_DAYS } from "./levels/c1.js";
import { C2_DAYS } from "./levels/c2.js";
import { A1_MEANINGS } from "./meanings/a1.js";
import { A2_MEANINGS } from "./meanings/a2.js";
import { B1_MEANINGS } from "./meanings/b1.js";
import { B2_MEANINGS } from "./meanings/b2.js";
import { C1_MEANINGS } from "./meanings/c1.js";
import { C2_MEANINGS } from "./meanings/c2.js";

/** The order of the language cells in every row; `meanings` and `examples` put the English word before them as an id. */
const LANGUAGES = ["en", "ru", "uk", "cs", "pl", "de", "fr", "es", "it", "pt", "kk"] as const;

const LEVELS: Record<string, { words: string; meanings: string; examples: string }> = {
  A1: { words: A1_DAYS, meanings: A1_MEANINGS, examples: A1_EXAMPLES },
  A2: { words: A2_DAYS, meanings: A2_MEANINGS, examples: A2_EXAMPLES },
  B1: { words: B1_DAYS, meanings: B1_MEANINGS, examples: B1_EXAMPLES },
  B2: { words: B2_DAYS, meanings: B2_MEANINGS, examples: B2_EXAMPLES },
  C1: { words: C1_DAYS, meanings: C1_MEANINGS, examples: C1_EXAMPLES },
  C2: { words: C2_DAYS, meanings: C2_MEANINGS, examples: C2_EXAMPLES },
};

export const DAILY_WORDS_PER_LEVEL = 60;

// The files list words by topic; a stride that shares no divisor with 60 keeps a week from being all family or all food.
const STRIDE = 17;

/** What the deploy's seed writes to `daily_words`; the app itself reads only the table. */
export function dailyWordRows(): DailyWordRow[] {
  return Object.entries(LEVELS).flatMap(([level, { words, meanings, examples }]) => {
    const meaningOf = byWord(meanings);
    const exampleOf = byWord(examples);
    return cellsOf(words).map((cells, index) => {
      const word = cells[0] ?? "";
      return {
        level,
        position: (index * STRIDE) % DAILY_WORDS_PER_LEVEL,
        texts: byLanguage(cells),
        meanings: byLanguage(meaningOf.get(word) ?? []),
        examples: byLanguage(exampleOf.get(word) ?? []),
      };
    });
  });
}

/** From the easiest to the hardest. */
export const DAILY_WORD_LEVELS: readonly string[] = Object.keys(LEVELS);

const cellsOf = (rows: string): string[][] =>
  rows
    .trim()
    .split("\n")
    .map((row) => row.split("|"));

const byWord = (rows: string) => new Map(cellsOf(rows).map(([word, ...cells]) => [word, cells]));

const byLanguage = (cells: string[]): Record<string, string> =>
  Object.fromEntries(LANGUAGES.map((lang, i) => [lang, cells[i] ?? ""]));
