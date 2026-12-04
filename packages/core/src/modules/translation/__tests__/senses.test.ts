import { describe, expect, it } from "vitest";
import { MAX_SENSES, normalizeSenses, senseLabelLangs } from "../senses.js";

const langs = { learning: "en", native: "ru" };
const river = { anchor: "land along a river", learning: "river side", native: "берег" };
const money = { anchor: "financial institution", learning: "money", native: "банк" };
const tilt = { anchor: "tilt an aircraft in a turn", learning: "plane turn", native: "крен" };

describe("senseLabelLangs", () => {
  it("labels a studied word in its own language and the native one", () => {
    expect(
      senseLabelLangs({ sourceLang: "en", targetLangs: ["ru", "cs"], nativeLang: "ru", offerSenses: true }),
    ).toEqual(langs);
  });

  it("labels a native word in the first studied target", () => {
    expect(
      senseLabelLangs({ sourceLang: "ru", targetLangs: ["cs", "en"], nativeLang: "ru", offerSenses: true }),
    ).toEqual({
      learning: "cs",
      native: "ru",
    });
  });

  it("has no labels without a native language or a studied one", () => {
    expect(senseLabelLangs({ sourceLang: "en", targetLangs: ["ru"], offerSenses: true })).toBeUndefined();
    expect(
      senseLabelLangs({ sourceLang: "ru", targetLangs: ["ru"], nativeLang: "ru", offerSenses: true }),
    ).toBeUndefined();
  });

  it("has no labels for a caller that did not ask for meanings", () => {
    expect(senseLabelLangs({ sourceLang: "en", targetLangs: ["ru"], nativeLang: "ru" })).toBeUndefined();
  });
});

describe("normalizeSenses", () => {
  it("puts the card's own sense first", () => {
    expect(normalizeSenses([river, money], "Financial institution ", langs)).toEqual({
      learningLang: "en",
      nativeLang: "ru",
      items: [money, river],
    });
  });

  it("offers no choice for a word with one meaning", () => {
    expect(normalizeSenses([money], money.anchor, langs)).toBeUndefined();
  });

  it("offers no choice when the card's sense is not among them", () => {
    expect(normalizeSenses([river, tilt], money.anchor, langs)).toBeUndefined();
    expect(normalizeSenses([river, money], undefined, langs)).toBeUndefined();
  });

  it("drops blank, malformed and repeated senses", () => {
    const result = normalizeSenses(
      [money, { ...river, native: " " }, "bank", { ...money, anchor: "a bank (finance)" }, river],
      money.anchor,
      langs,
    );
    expect(result?.items).toEqual([money, river]);
  });

  it(`keeps at most ${MAX_SENSES} meanings`, () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ anchor: `sense ${i}`, learning: `l${i}`, native: `n${i}` }));
    expect(normalizeSenses(many, "sense 7", langs)?.items.map((s) => s.anchor)).toEqual([
      "sense 7",
      "sense 0",
      "sense 1",
      "sense 2",
      "sense 3",
    ]);
  });
});
