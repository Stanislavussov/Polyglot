/**
 * Spec — the prepared words of the day:
 *
 * 1. Every level has exactly 60 words, one for each turn, in every language of the app.
 * 2. Within a level no language meets the same text twice.
 * 3. Every cell is filled and written in its language's alphabet.
 * 4. Every word comes with its meaning and an example in every language, so a learner never waits for one to be made.
 */
import { describe, expect, it } from "vitest";
import { getSupportedLangs } from "../i18n/i18n.js";
import { dailyWordRows } from "./daily-words.js";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LANGS: readonly string[] = getSupportedLangs();
const CYRILLIC = new Set(["ru", "uk", "kk"]);
const rowsOf = (level: string) => dailyWordRows().filter((row) => row.level === level);

describe("dailyWordRows", () => {
  it.each(LEVELS)("gives %s learners 60 different words in every language", (level) => {
    const rows = rowsOf(level);
    expect(rows.map((row) => row.position).sort((a, b) => a - b)).toEqual(Array.from({ length: 60 }, (_, i) => i));
    for (const lang of LANGS) {
      const texts = rows.map((row) => row.texts[lang]?.toLowerCase());
      expect(texts.filter((text, i) => texts.indexOf(text) !== i)).toEqual([]);
    }
  });

  it.each(LANGS)("writes every %s word in its own alphabet", (lang) => {
    const allowed = CYRILLIC.has(lang) ? /^[\p{Script=Cyrillic}'’ʼ -]+$/u : /^[\p{Script=Latin}'’ -]+$/u;
    expect(dailyWordRows().filter((row) => !allowed.test(row.texts[lang] ?? ""))).toEqual([]);
  });

  it.each(LANGS)("explains every word in %s and gives an example", (lang) => {
    const bare = dailyWordRows().filter((row) => !row.meanings[lang] || !row.examples[lang]);
    expect(bare.map((row) => row.texts.en)).toEqual([]);
  });
});
