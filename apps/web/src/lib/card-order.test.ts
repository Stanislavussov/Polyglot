import { describe, expect, it } from "vitest";
import { nativeFold, splitAnswer, splitLead, splitNative } from "./card-order";

const ru = { lang: "ru", text: "чернослив" };
const cs = { lang: "cs", text: "sušené švestky" };
const de = { lang: "de", text: "Backpflaumen" };
const en = { lang: "en", text: "prunes" };

describe("splitNative", () => {
  it("pulls the native-language translation out of the list", () => {
    expect(splitNative([cs, ru, de], "ru")).toEqual({ native: ru, others: [cs, de] });
  });

  it("keeps the order of the other languages", () => {
    expect(splitNative([de, cs, ru], "ru").others).toEqual([de, cs]);
  });

  it("has no native block when the word was typed in the native language", () => {
    expect(splitNative([cs, de], "ru")).toEqual({ native: null, others: [cs, de] });
  });

  it("has no native block before settings load", () => {
    expect(splitNative([ru, cs], undefined)).toEqual({ native: null, others: [ru, cs] });
  });
});

// The rating asks "how well did you remember it?", so it must come after whatever answers the card.
describe("splitAnswer", () => {
  it("answers a foreign word with its native translation", () => {
    expect(splitAnswer([cs, ru, de], "ru", ["cs"])).toEqual({ answer: [ru], rest: [cs, de] });
  });

  it("answers a native word with the languages being learned, in the learner's order", () => {
    expect(splitAnswer([de, cs, en], "ru", ["en", "cs"])).toEqual({ answer: [en, cs], rest: [de] });
  });

  it("answers a native word with the language of the plan alone, the other languages below", () => {
    expect(splitAnswer([en, cs, de], "ru", ["cs"])).toEqual({ answer: [cs], rest: [en, de] });
  });

  it("answers with every translation when none is native or being learned", () => {
    expect(splitAnswer([cs, de], "ru", ["en"])).toEqual({ answer: [cs, de], rest: [] });
  });

  it("answers with every translation before settings load", () => {
    expect(splitAnswer([ru, cs], undefined, undefined)).toEqual({ answer: [ru, cs], rest: [] });
  });
});

// The translate card leads with one answer, grouped at the top; it is the language the server's quick answer is in,
// so the quick translation and the final one land in the same place.
describe("splitLead", () => {
  it("leads a studied-language word with its native translation", () => {
    expect(splitLead([de, ru], "cs", "ru", ["cs", "de"])).toEqual({ lead: ru, rest: [de] });
  });

  it("leads a native-language word with the first studied language", () => {
    expect(splitLead([cs, de], "ru", "ru", ["de", "cs"])).toEqual({ lead: de, rest: [cs] });
  });

  it("has no lead until the answer's translation arrives, so another language never stands in for it", () => {
    expect(splitLead([de, { lang: "ru", text: " " }], "cs", "ru", ["cs", "de"])).toEqual({
      lead: null,
      rest: [de, { lang: "ru", text: " " }],
    });
  });

  it("has no lead before settings load", () => {
    expect(splitLead([ru, cs], "en", undefined, undefined)).toEqual({ lead: null, rest: [ru, cs] });
  });
});

describe("nativeFold", () => {
  const usage = (examples: number) => ({
    explanation: "About the word.",
    examples: Array.from({ length: examples }, () => ({})),
  });

  it("shows the meaning and folds the note about the word, as a studied language folds its extras", () => {
    expect(nativeFold("Meaning.", usage(2))).toEqual({ lead: "meaning", hasMore: true });
  });

  it("has nothing to fold when the meaning comes alone", () => {
    expect(nativeFold("Meaning.", null)).toEqual({ lead: "meaning", hasMore: false });
  });

  it("leads with the note when there is no meaning, folding only its examples", () => {
    expect(nativeFold(null, usage(1))).toEqual({ lead: "usage", hasMore: true });
    expect(nativeFold(null, usage(0))).toEqual({ lead: "usage", hasMore: false });
  });

  it("draws nothing when there is neither", () => {
    expect(nativeFold(null, null)).toEqual({ lead: null, hasMore: false });
  });
});
