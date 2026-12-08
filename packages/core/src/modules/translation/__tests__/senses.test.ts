import { describe, expect, it } from "vitest";
import { MAX_SENSES, normalizeSenses, senseLangs } from "../senses.js";

const langs = ["en", "ru", "cs"];
const river = { anchor: "land along a river", labels: { en: "river side", ru: "берег", cs: "břeh" } };
const money = { anchor: "financial institution", labels: { en: "money", ru: "банк", cs: "banka" } };
const tilt = { anchor: "tilt an aircraft in a turn", labels: { en: "plane turn", ru: "крен", cs: "náklon" } };

describe("senseLangs", () => {
  it("explains a meaning in the learner's own language first, then translates it into the languages they study", () => {
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru", "cs"], nativeLang: "ru", offerSenses: true })).toEqual([
      "ru",
      "cs",
    ]);
    expect(senseLangs({ sourceLang: "ru", targetLangs: ["cs", "en"], nativeLang: "ru", offerSenses: true })).toEqual([
      "ru",
      "cs",
      "en",
    ]);
  });

  it("explains a word whose card has no other language in the learner's language alone", () => {
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru"], nativeLang: "ru", offerSenses: true })).toEqual(["ru"]);
  });

  it("falls back to the word's own language when the learner's is unknown", () => {
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru", "cs"], offerSenses: true })).toEqual(["en", "ru", "cs"]);
  });

  it("has nothing for a caller that did not ask", () => {
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru"], nativeLang: "ru" })).toBeUndefined();
  });
});

describe("normalizeSenses", () => {
  it("puts the card's own sense first", () => {
    expect(normalizeSenses([river, money], "Financial institution ", langs)).toEqual({ langs, items: [money, river] });
  });

  it("offers no choice for a word with one meaning", () => {
    expect(normalizeSenses([money], money.anchor, langs)).toBeUndefined();
  });

  it("offers no choice when the card's sense is not among them", () => {
    expect(normalizeSenses([river, tilt], money.anchor, langs)).toBeUndefined();
    expect(normalizeSenses([river, money], undefined, langs)).toBeUndefined();
  });

  it("drops a meaning missing a language, malformed ones and repeats", () => {
    const result = normalizeSenses(
      [
        money,
        { ...tilt, labels: { en: "plane turn", ru: "крен" } },
        { ...river, labels: { ...river.labels, cs: " " } },
        "bank",
        { ...money, anchor: "a bank (finance)" },
        river,
      ],
      money.anchor,
      langs,
    );
    expect(result?.items).toEqual([money, river]);
  });

  it("keeps a slang or figurative side even when it translates like the card's own", () => {
    const slang = {
      anchor: "a reliable source of money (slang)",
      labels: { en: "slang: cash cow", ru: "банк", cs: "banka" },
    };
    expect(normalizeSenses([money, slang, river], money.anchor, langs)?.items).toEqual([money, slang, river]);
  });

  it("keeps only the card's languages, trimmed", () => {
    const extra = {
      anchor: " land along a river ",
      labels: { en: " river side", ru: "берег ", cs: "břeh", de: "Ufer" },
    };
    expect(normalizeSenses([money, extra], money.anchor, langs)?.items[1]).toEqual(river);
  });

  it(`keeps at most ${MAX_SENSES} meanings`, () => {
    const many = Array.from({ length: 8 }, (_, i) => ({
      anchor: `sense ${i}`,
      labels: { en: `e${i}`, ru: `r${i}`, cs: `c${i}` },
    }));
    expect(normalizeSenses(many, "sense 7", langs)?.items.map((s) => s.anchor)).toEqual([
      "sense 7",
      "sense 0",
      "sense 1",
      "sense 2",
      "sense 3",
    ]);
  });
});
