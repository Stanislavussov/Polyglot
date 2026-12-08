import { describe, expect, it } from "vitest";
import { entryStageUp, wordStage, wordStageCounts } from "./word-stage.js";

const row = (before: [number, number], after: [number, number]) => ({
  previous: { interval: before[0], reviewCount: before[1] },
  interval: after[0],
  reviewCount: after[1],
});

describe("wordStage", () => {
  it("places a word on the stage its schedule has reached", () => {
    expect(wordStage({ interval: 1, reviewCount: 0 })).toBe("new");
    expect(wordStage({ interval: 1, reviewCount: 1 })).toBe("learning");
    expect(wordStage({ interval: 5, reviewCount: 2 })).toBe("learning");
    expect(wordStage({ interval: 6, reviewCount: 2 })).toBe("known");
    expect(wordStage({ interval: 20, reviewCount: 3 })).toBe("known");
    expect(wordStage({ interval: 21, reviewCount: 4 })).toBe("mature");
  });
});

describe("entryStageUp", () => {
  it("reports the stage a recalled word climbed to", () => {
    expect(entryStageUp("good", [row([1, 0], [1, 1])])).toBe("learning");
    expect(entryStageUp("good", [row([1, 1], [6, 2])])).toBe("known");
    expect(entryStageUp("easy", [row([15, 3], [50, 4])])).toBe("mature");
  });

  it("never counts a forgotten word as moving up, even a brand-new one", () => {
    expect(entryStageUp("again", [row([1, 0], [1, 1])])).toBeNull();
    expect(entryStageUp("hard", [row([1, 0], [2, 1])])).toBeNull();
  });

  it("reports nothing when the word stayed on its stage or nothing was rescheduled", () => {
    expect(entryStageUp("good", [row([6, 2], [15, 3])])).toBeNull();
    expect(entryStageUp("good", [])).toBeNull();
  });

  it("takes the highest stage any language row reached", () => {
    expect(entryStageUp("good", [row([1, 0], [1, 1]), row([1, 1], [6, 2])])).toBe("known");
  });
});

describe("wordStageCounts", () => {
  it("adds up to the number of words, one stage per word", () => {
    const counts = wordStageCounts([
      { interval: 1, reviewed: false, entries: 3 },
      { interval: 1, reviewed: true, entries: 2 },
      { interval: 6, reviewed: true, entries: 1 },
      { interval: 15, reviewed: true, entries: 1 },
      { interval: 38, reviewed: true, entries: 4 },
    ]);
    expect(counts).toEqual({ new: 3, learning: 2, known: 2, mature: 4 });
  });

  it("is all zeros for an empty dictionary", () => {
    expect(wordStageCounts([])).toEqual({ new: 0, learning: 0, known: 0, mature: 0 });
  });
});
