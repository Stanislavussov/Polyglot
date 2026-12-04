import { describe, expect, it } from "vitest";
import { previewLang } from "./sense-preview";

describe("previewLang", () => {
  it("previews a studied word's meaning in the learner's own language", () => {
    expect(previewLang(["en", "ru", "cs"], "ru")).toBe("ru");
  });

  it("previews a native word in its own language, which is the learner's", () => {
    expect(previewLang(["ru", "cs"], "ru")).toBe("ru");
  });

  it("falls back to the word's language when the card has no native one", () => {
    expect(previewLang(["en", "cs"], "ru")).toBe("en");
    expect(previewLang(["en", "cs"], undefined)).toBe("en");
  });
});
