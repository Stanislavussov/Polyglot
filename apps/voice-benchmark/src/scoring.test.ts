import { describe, expect, it } from "vitest";
import type { SttCase } from "./cases.js";
import { normalizeForMatch, percentile, scoreMistake, seededOrder, tallyTurnEnd } from "./scoring.js";

const tense: SttCase = { id: "t", lang: "en", spoken: "Yesterday I go home.", keep: ["i go"], tidy: ["i went"] };

describe("scoreMistake", () => {
  it("is kept when the wrong form reaches the transcript, whatever the punctuation and case", () => {
    expect(scoreMistake("yesterday, I GO home", tense)).toBe("kept");
  });

  it("is tidied when the transcriber wrote the correct form instead", () => {
    expect(scoreMistake("Yesterday I went home.", tense)).toBe("tidied");
  });

  it("is lost when neither form came through", () => {
    expect(scoreMistake("Yesterday I gave home.", tense)).toBe("lost");
  });

  it("matches whole words only, so 'i going' is not 'i go'", () => {
    expect(scoreMistake("Yesterday I going home.", tense)).toBe("lost");
  });
});

describe("normalizeForMatch", () => {
  it("drops Cyrillic stress marks and folds ё, but keeps Latin letters that contain an acute", () => {
    expect(normalizeForMatch("Ещё за\u0301мок!", "ru")).toBe("еще замок");
    expect(normalizeForMatch("Wczoraj poszedłem, kto\u0301ry", "pl")).toBe("wczoraj poszedłem który");
  });
});

describe("tallyTurnEnd", () => {
  it("separates cut-offs (answered too early) from needless waits", () => {
    expect(
      tallyTurnEnd([
        { expected: true, predicted: true },
        { expected: false, predicted: true },
        { expected: true, predicted: false },
        { expected: false, predicted: false },
      ]),
    ).toEqual({ total: 4, correct: 2, cutOffs: 1, needlessWaits: 1 });
  });
});

describe("percentile", () => {
  it("picks nearest-rank values and survives an empty list", () => {
    expect(percentile([300, 100, 200, 400], 50)).toBe(200);
    expect(percentile([300, 100, 200, 400], 95)).toBe(400);
    expect(percentile([], 50)).toBe(0);
  });
});

describe("seededOrder", () => {
  it("is stable for a seed, keeps every item, and varies between seeds", () => {
    const items = ["a", "b", "c", "d", "e"];
    expect(seededOrder(items, "x")).toEqual(seededOrder(items, "x"));
    expect([...seededOrder(items, "x")].sort()).toEqual(items);
    const orders = new Set(["1", "2", "3", "4", "5", "6"].map((seed) => seededOrder(items, seed).join("")));
    expect(orders.size).toBeGreaterThan(1);
  });
});
