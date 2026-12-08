import { describe, expect, it } from "vitest";
import { BENCHMARK_LANGS, STT_CASES, TTS_CASES, TURN_END_CASES } from "./cases.js";
import { normalizeForMatch, scoreMistake } from "./scoring.js";

describe("voice benchmark fixtures", () => {
  it("gives every shipped language tutor lines, a mistake to transcribe and an end-of-turn pair", () => {
    for (const lang of BENCHMARK_LANGS) {
      expect(TTS_CASES.filter((c) => c.lang === lang && !c.stress).length, lang).toBeGreaterThanOrEqual(3);
      expect(
        STT_CASES.some((c) => c.lang === lang),
        lang,
      ).toBe(true);
      expect(
        TURN_END_CASES.some((c) => c.lang === lang && c.complete),
        lang,
      ).toBe(true);
      expect(
        TURN_END_CASES.some((c) => c.lang === lang && !c.complete),
        lang,
      ).toBe(true);
    }
  });

  it("uses unique ids within each set", () => {
    for (const cases of [TTS_CASES, STT_CASES, TURN_END_CASES]) {
      const ids = cases.map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("writes each homograph twice: without marks, and with a combining acute on one vowel", () => {
    const stressed = TTS_CASES.filter((c) => c.stress === "stressed");
    expect(stressed.length).toBeGreaterThanOrEqual(10);
    for (const c of stressed) {
      expect(c.text.match(/\u0301/gu)?.length, c.id).toBe(1);
      const plain = TTS_CASES.find((p) => p.id === c.id.replace("-stressed", "-plain"));
      expect(plain?.text).toBe(c.text.replace("\u0301", ""));
    }
  });

  // A fixture whose own text did not score "kept" would blame the transcriber for our typo.
  it.each(STT_CASES.map((c) => [c.id, c] as const))("%s scores kept on its own spoken text", (_id, sttCase) => {
    expect(scoreMistake(sttCase.spoken, sttCase)).toBe("kept");
    for (const fragment of sttCase.tidy) {
      expect(normalizeForMatch(sttCase.spoken, sttCase.lang)).not.toContain(normalizeForMatch(fragment, sttCase.lang));
    }
  });
});
