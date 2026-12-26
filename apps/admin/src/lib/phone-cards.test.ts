import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(import.meta.dirname, "../components");
const TABLES = readdirSync(DIR)
  .filter((file) => file.endsWith(".vue"))
  .map((file) => ({ file, source: readFileSync(join(DIR, file), "utf8") }))
  .filter(({ source }) => source.includes("<table"));

/**
 * On a phone a table is a list of cards (styles/tailwind.css). A cell that does not say what it is
 * would stand there as a bare number, and a table without the class would run off the screen.
 */
describe("tables on a phone", () => {
  it.each(TABLES)("$file is a list of cards, with every value named", ({ source }) => {
    expect(source).toMatch(/<table(?: v-else)? class="phone-cards /);
    const cells = source.match(/<td\b[^>]*>/g) ?? [];
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.filter((cell) => !/data-(label|card)=|colspan=/.test(cell))).toEqual([]);
  });
});
