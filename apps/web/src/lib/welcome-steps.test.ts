import { describe, expect, it } from "vitest";
import {
  DEMO_WORD_LIMIT,
  demoWords,
  languageOfWord,
  resumeStep,
  stepNumber,
  WELCOME_STEP_COUNT,
} from "./welcome-steps";

describe("resumeStep", () => {
  it("starts a learner who never opened onboarding at the native language", () => {
    expect(resumeStep(0, [])).toBe("native");
    expect(resumeStep(1, ["en"])).toBe("native");
  });

  it("returns a learner to the step the server saved, so a reload loses nothing", () => {
    expect(resumeStep(2, ["en"])).toBe("languages");
    expect(resumeStep(3, ["en"])).toBe("demo");
  });

  it("sends a learner back to the languages when the demo has nothing to translate into", () => {
    expect(resumeStep(3, [])).toBe("languages");
  });
});

describe("stepNumber", () => {
  it("counts four visible steps and keeps the last one on the closing screen", () => {
    expect(WELCOME_STEP_COUNT).toBe(4);
    expect(stepNumber("native")).toBe(1);
    expect(stepNumber("languages")).toBe(2);
    expect(stepNumber("levels")).toBe(3);
    expect(stepNumber("demo")).toBe(4);
    expect(stepNumber("done")).toBe(4);
  });
});

describe("demoWords", () => {
  it("takes turns between languages, so every language the learner picked shows up", () => {
    const words = demoWords({ en: ["cozy", "tea", "rain"], de: ["Haus", "Baum", "Brot"] });
    expect(words.slice(0, 2)).toEqual([
      { lang: "en", word: "cozy" },
      { lang: "de", word: "Haus" },
    ]);
  });

  it("drops a word repeated across languages and caps the list", () => {
    const words = demoWords({
      en: ["taxi", "a", "b", "c"],
      de: ["taxi", "d", "e", "f"],
      fr: ["g", "h", "i", "j"],
    });
    expect(words.filter((w) => w.word === "taxi")).toHaveLength(1);
    expect(words).toHaveLength(DEMO_WORD_LIMIT);
  });

  it("returns nothing when there are no hook words", () => {
    expect(demoWords({})).toEqual([]);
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
