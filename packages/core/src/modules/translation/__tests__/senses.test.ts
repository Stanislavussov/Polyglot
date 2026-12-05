import { describe, expect, it } from "vitest";
import { MAX_SENSES, normalizeSenses, senseLangs } from "../senses.js";

const langs = ["en", "ru", "cs"];
const river = { anchor: "land along a river", labels: { en: "river side", ru: "берег", cs: "břeh" } };
const money = { anchor: "financial institution", labels: { en: "money", ru: "банк", cs: "banka" } };
const tilt = { anchor: "tilt an aircraft in a turn", labels: { en: "plane turn", ru: "крен", cs: "náklon" } };

describe("senseLangs", () => {
  it("explains a meaning in every language on the card, the word's own first", () => {
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru", "cs"], offerSenses: true })).toEqual(langs);
    expect(senseLangs({ sourceLang: "ru", targetLangs: ["cs", "ru"], offerSenses: true })).toEqual(["ru", "cs"]);
  });

  it("has nothing for a card in one language or a caller that did not ask", () => {
    expect(senseLangs({ sourceLang: "ru", targetLangs: ["ru"], offerSenses: true })).toBeUndefined();
    expect(senseLangs({ sourceLang: "en", targetLangs: ["ru"] })).toBeUndefined();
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

  it("drops a meaning that translates just like the card's own, since picking it changes nothing", () => {
    const sameWords = { anchor: "a bank building", labels: { en: "the building", ru: "Банк", cs: "banka" } };
    expect(normalizeSenses([money, sameWords, river], money.anchor, langs)?.items).toEqual([money, river]);
    expect(normalizeSenses([money, sameWords], money.anchor, langs)).toBeUndefined();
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
