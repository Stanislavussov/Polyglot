import { describe, expect, it } from "vitest";
import { guessNative, LEVEL_ANSWERS, languageOfWord, resumeStep, welcomeSteps } from "./welcome-steps";

describe("resumeStep", () => {
  it("starts with the languages until the level is known", () => {
    expect(resumeStep(0, [])).toBe("languages");
    expect(resumeStep(2, ["en"])).toBe("languages");
  });

  it("returns a learner who reached the games to them, so a reload loses nothing", () => {
    expect(resumeStep(3, ["en"])).toBe("feed");
  });

  it("asks for the languages again when there are none to deal words in", () => {
    expect(resumeStep(3, [])).toBe("languages");
  });
});

describe("welcomeSteps", () => {
  it("has the run last, and only for whoever can play it", () => {
    expect(welcomeSteps(false)).toEqual(["languages", "level", "feed", "snake"]);
    expect(welcomeSteps(true)).toEqual([...welcomeSteps(false), "run"]);
  });
});

describe("guessNative", () => {
  it("takes the first language of the device that we know, whatever its region", () => {
    expect(guessNative(["pt-BR", "en-US"], ["en", "pt"])).toBe("pt");
    expect(guessNative(["ja-JP", "en-US"], ["en", "pt"])).toBe("en");
  });

  it("guesses nothing when it knows none of them", () => {
    expect(guessNative(["ja-JP"], ["en", "pt"])).toBeUndefined();
    expect(guessNative([], ["en"])).toBeUndefined();
  });
});

describe("languageOfWord", () => {
  it("takes the language of a friend's word as the one to learn, unless it is their own or not taught", () => {
    expect(languageOfWord("cs", "ru", ["cs", "de"])).toBe("cs");
    expect(languageOfWord("ru", "ru", ["cs", "de"])).toBeNull();
    expect(languageOfWord("xx", "ru", ["cs", "de"])).toBeNull();
    expect(languageOfWord(null, "ru", ["cs", "de"])).toBeNull();
  });
});

describe("LEVEL_ANSWERS", () => {
  it("goes from the lowest level up, each once", () => {
    const levels = LEVEL_ANSWERS.map(({ level }) => level);
    expect(levels).toEqual([...new Set(levels)].sort());
  });
});
