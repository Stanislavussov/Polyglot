import { describe, expect, it } from "vitest";
import type { WordToShare } from "../../ports/shared-word.repository.js";
import { dictionaryWordFor, meaningsFor, missingLanguages } from "./for-learner.js";

const zamek: WordToShare = {
  original: "zámek",
  sourceLang: "cs",
  inputType: "word",
  emoji: "🏰",
  translations: [
    { lang: "en", text: "castle" },
    { lang: "ru", text: "замок" },
    { lang: "de", text: "Schloss" },
  ],
};
const reader = (nativeLang: string, ...learningLangs: string[]) => ({ nativeLang, learningLangs });

describe("a shared word for its reader", () => {
  it("is shown in the reader's own languages, native first, and never in others", () => {
    expect(meaningsFor(zamek, reader("ru", "cs", "de")).map(({ text }) => text)).toEqual(["замок", "Schloss"]);
  });

  it("asks only for languages the sender did not have", () => {
    expect(missingLanguages(zamek, reader("fr", "cs", "de", "pl"))).toEqual(["fr", "pl"]);
  });

  it("is kept as it is by someone who learns or speaks its language", () => {
    expect(dictionaryWordFor(zamek, reader("ru", "cs"))).toEqual({
      text: "zámek",
      lang: "cs",
      translations: [{ lang: "ru", text: "замок" }],
    });
    expect(dictionaryWordFor(zamek, reader("cs", "en"))?.translations).toEqual([{ lang: "en", text: "castle" }]);
  });

  it("is kept in a language the reader learns when they do not learn its own", () => {
    expect(dictionaryWordFor(zamek, reader("ru", "de"))).toEqual({
      text: "Schloss",
      lang: "de",
      translations: [{ lang: "ru", text: "замок" }],
    });
  });

  it("cannot be kept while its translations are missing", () => {
    expect(dictionaryWordFor(zamek, reader("fr", "cs"))).toBeNull();
    expect(dictionaryWordFor(zamek, reader("fr", "de"))).toBeNull();
    expect(dictionaryWordFor(zamek, reader("ru", "pl"))).toBeNull();
  });
});
