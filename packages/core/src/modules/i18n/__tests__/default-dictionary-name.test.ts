import { describe, expect, it } from "vitest";
import { defaultDictionaryName } from "../default-dictionary-name.js";

describe("defaultDictionaryName", () => {
  it("names the main dictionary in the learner's native language", () => {
    expect(defaultDictionaryName("ru")).toBe("Мои слова");
    expect(defaultDictionaryName("en")).toBe("My Words");
  });

  it("falls back to English for a native language we have no locale for, or none yet", () => {
    expect(defaultDictionaryName("ja")).toBe("My Words");
    expect(defaultDictionaryName(undefined)).toBe("My Words");
  });

  it("fits the name limit in every locale", () => {
    for (const lang of ["en", "ru", "cs", "de", "fr", "es", "it", "pt", "uk", "pl", "kk"]) {
      // MAX_DICTIONARY_NAME_LENGTH, which this module may not import.
      expect(defaultDictionaryName(lang).length).toBeLessThanOrEqual(32);
    }
  });
});
