import { describe, expect, it } from "vitest";
import { showsTranslation } from "./card-reveal";

const target = (text: string) => ({
  lang: "cs",
  text,
  expressionType: null,
  equivalentNote: null,
  usageNote: null,
  connotationWarning: null,
  alternatives: [],
  synonyms: [],
  examples: [],
});

describe("showsTranslation", () => {
  it("waits while the card has only its header", () => {
    expect(showsTranslation({ translations: [], nativeMeaning: null })).toBe(false);
    expect(showsTranslation({ translations: [target(" ")], nativeMeaning: "" })).toBe(false);
  });

  it("is ready once the first translation or the meaning arrives", () => {
    expect(showsTranslation({ translations: [target("ahoj")], nativeMeaning: null })).toBe(true);
    expect(showsTranslation({ translations: [], nativeMeaning: "приветствие" })).toBe(true);
  });
});
