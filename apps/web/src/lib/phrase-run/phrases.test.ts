import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fullPhrase, phraseGaps, RUN_LEVELS, type RunPhrase } from "./phrases";
import phrasesJson from "./phrases.json";

const PHRASES = phrasesJson as unknown as readonly RunPhrase[];
const AUDIO = fileURLToPath(new URL("../../../public/run/audio/", import.meta.url));
const LANGUAGES = readdirSync(new URL("../../../../../packages/core/src/modules/i18n/locales/", import.meta.url))
  .map((file) => file.replace(".json", ""))
  .filter((code) => code !== "en");

describe("the phrases of the run", () => {
  it("has enough phrases for every stretch of every level", () => {
    for (const level of RUN_LEVELS)
      for (const step of [0, 1, 2])
        expect(PHRASES.filter((phrase) => phrase.level === level && phrase.step === step).length).toBeGreaterThan(4);
  });

  it("gives each phrase its own id, three different words at every gap and a recording", () => {
    expect(new Set(PHRASES.map(({ id }) => id)).size).toBe(PHRASES.length);
    for (const phrase of PHRASES) {
      const gaps = phraseGaps(phrase);
      expect(gaps.length, phrase.id).toBeGreaterThan(0);
      for (const { words } of gaps) expect(new Set(words).size, phrase.id).toBe(3);
      expect(fullPhrase(phrase), phrase.id).not.toMatch(/ {2}|undefined/);
      expect(existsSync(`${AUDIO}${phrase.id}.mp3`), phrase.id).toBe(true);
    }
  });

  it("says what each phrase means in every language of the site", () => {
    for (const { id, hints } of PHRASES)
      for (const code of LANGUAGES) expect(hints[code]?.trim(), `${id} ${code}`).toBeTruthy();
  });
});
