import { describe, expect, it } from "vitest";
import { unlistedLanguageName } from "../client/unlisted-language";
import { findLanguages, WORLD_LANGUAGES } from "./world-languages";

const named = WORLD_LANGUAGES.map((code) => ({
  code,
  name: unlistedLanguageName(code, "ru"),
  aliases: [unlistedLanguageName(code, code), unlistedLanguageName(code, "en")],
}));
const codes = (typed: string) => findLanguages(typed, named).map((language) => language.code);

describe("the languages a photo may be in", () => {
  it("are listed once and have a name to show", () => {
    expect(new Set(WORLD_LANGUAGES).size).toBe(WORLD_LANGUAGES.length);
    expect(named.filter(({ code, name }) => name === code).map(({ code }) => code)).toEqual([]);
  });

  it("are found by their name, their own name and their code", () => {
    expect(codes("турец")).toEqual(["tr"]);
    expect(codes("Türk")).toContain("tr");
    expect(codes("japan")).toEqual(["ja"]);
    expect(codes("turk")).toContain("tr");
    expect(codes("ja")).toContain("ja");
    expect(codes("  ")).toHaveLength(WORLD_LANGUAGES.length);
    expect(codes("qqq")).toEqual([]);
  });

  it("put a name that begins with the letters first", () => {
    const found = codes("гре");
    expect(found[0]).toBe("el");
  });
});
