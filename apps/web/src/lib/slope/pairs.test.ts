import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fullPair, meaningOf, PAIR_KINDS, PAIR_LEVELS, partnerOf, type WordPair } from "@polyglot/core/slope-pairs";
import pairsJson from "@polyglot/core/slope-pairs.json";
import { describe, expect, it } from "vitest";

const PAIRS = pairsJson as unknown as readonly WordPair[];
const AUDIO = fileURLToPath(new URL("../../../public/slope/audio/", import.meta.url));
const LANGUAGES = readdirSync(new URL("../../../../../packages/core/src/modules/i18n/locales/", import.meta.url)).map(
  (file) => file.replace(".json", ""),
);

describe("the pairs of the slope", () => {
  it("gives each pair its own id, different words, a meaning in every site language and a recording", () => {
    expect(new Set(PAIRS.map(({ id }) => id)).size).toBe(PAIRS.length);
    for (const { id, words, meanings } of PAIRS) {
      expect(new Set(words).size, id).toBe(words.length);
      expect(words.length, id).toBeGreaterThan(2);
      for (const code of LANGUAGES) expect(meanings[code]?.trim(), `${id} ${code}`).toBeTruthy();
      expect(existsSync(`${AUDIO}${id}.mp3`), id).toBe(true);
    }
  });

  it("has thirty pairs of each kind at each level, so that rides stay new for longer", () => {
    for (const kind of PAIR_KINDS)
      for (const level of PAIR_LEVELS)
        expect(
          PAIRS.filter((pair) => pair.kind === kind && pair.level === level).length,
          `${kind} ${level}`,
        ).toBeGreaterThanOrEqual(30);
  });

  it("teaches no pair twice and calls none of them wrong elsewhere, at another level neither", () => {
    const said = (pair: WordPair, word: string) => `${pair.kind}: ${partnerOf(pair)} + ${word}`;
    const right = new Set(PAIRS.map((pair) => said(pair, pair.words[0])));
    expect(right.size).toBe(PAIRS.length);
    expect(
      PAIRS.flatMap((pair) => pair.words.slice(1).map((word) => said(pair, word))).filter((pair) => right.has(pair)),
    ).toEqual([]);
  });

  it("puts the pair together and explains it in English to whoever speaks another language", () => {
    const pair = PAIRS.find(({ id }) => id === "p-turn-on") as WordPair;
    expect(fullPair(pair)).toBe("turn on the light");
    expect(partnerOf(pair)).toBe("turn");
    expect(meaningOf(pair, "de").text).toBe("das Licht anmachen");
    expect(meaningOf(pair, "ja")).toEqual({ lang: "en", text: "to make the light work" });
  });
});
