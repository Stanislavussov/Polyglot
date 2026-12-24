import { describe, expect, it } from "vitest";
import { buildTurnEndPrompt, plainlyUnfinished, turnEndSchema } from "./turn-end.js";

describe("plainlyUnfinished", () => {
  it.each([
    ["Yesterday I went to the cinema and", "en"],
    ["I bought the", "en"],
    ["um", "en"],
    ["Я хотел пойти в кино, но", "ru"],
    ["Мы поехали на", "ru"],
    ["Ich bin müde, weil", "de"],
    ["Fuimos al parque y", "es"],
    ["Wczoraj poszedłem do", "pl"],
    ["Мен кітап оқыдым және", "kk"],
  ])("stops on a connector: %s", (utterance, lang) => {
    expect(plainlyUnfinished(utterance, lang)).toBe("trailing_connector");
  });

  it("treats a transcript ending in an ellipsis or comma as a pause, not an end", () => {
    expect(plainlyUnfinished("I think that…", "en")).toBe("trailing_connector");
    expect(plainlyUnfinished("Well, first,", "en")).toBe("trailing_connector");
  });

  it("ignores the transcriber's closing punctuation and letter case", () => {
    expect(plainlyUnfinished("Yesterday I went there AND.", "en")).toBe("trailing_connector");
  });

  it("reads empty speech as unfinished", () => {
    expect(plainlyUnfinished("   ", "en")).toBe("unfinished_structure");
  });

  // A finished sentence must reach the model: the pre-check never answers "finished" by itself.
  it.each([
    ["I think so.", "en"],
    ["I'd love to.", "en"],
    ["А когда?", "ru"],
    ["Was ist das?", "de"],
    ["Quiero una.", "es"],
    ["Quand ?", "fr"],
    ["Yesterday I go to cinema.", "en"],
  ])("leaves a possibly finished utterance to the model: %s", (utterance, lang) => {
    expect(plainlyUnfinished(utterance, lang)).toBeNull();
  });

  it("falls back to English connectors for a language without its own list", () => {
    expect(plainlyUnfinished("Ik wil and", "nl")).toBe("trailing_connector");
  });
});

describe("buildTurnEndPrompt", () => {
  it("quotes the utterance and names the practised language", () => {
    const prompt = buildTurnEndPrompt({ utterance: "I want to go to the", lang: "en" });
    expect(prompt).toContain('"""\nI want to go to the\n"""');
    expect(prompt).toContain("speaking English");
  });

  it("includes the tutor's line only when there is one, so a short answer can count as finished", () => {
    expect(buildTurnEndPrompt({ utterance: "Pizza", lang: "en", tutorLine: "What did you eat?" })).toContain(
      "What did you eat?",
    );
    expect(buildTurnEndPrompt({ utterance: "Pizza", lang: "en" })).not.toContain("previous line");
  });
});

describe("turnEndSchema", () => {
  it("accepts a verdict and rejects an unknown reason", () => {
    const verdict = { complete: false, reason: "filler", mayGoOn: false };
    expect(turnEndSchema.parse(verdict)).toEqual(verdict);
    expect(() => turnEndSchema.parse({ ...verdict, reason: "maybe" })).toThrow();
  });
});
