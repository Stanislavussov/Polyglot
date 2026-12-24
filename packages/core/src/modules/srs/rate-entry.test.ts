import { describe, expect, it, vi } from "vitest";
import { rateEntry } from "./rate-entry.js";

const NOW = new Date("2026-11-07T12:00:00Z");

function ports(
  saved: boolean,
  rows: Array<{ translationId: number; srsDueDate: Date | null; srsReviewCount?: number }>,
) {
  return {
    vocabulary: {
      setDifficulty: vi.fn().mockResolvedValue(saved),
      findEntrySrsRows: vi
        .fn()
        .mockResolvedValue(rows.map((r) => ({ srsEaseFactor: 2.5, srsInterval: 1, srsReviewCount: 0, ...r }))),
      updateSrsState: vi.fn().mockResolvedValue(undefined),
    },
    reviews: { logReview: vi.fn().mockResolvedValue(undefined) },
  };
}

describe("rateEntry", () => {
  it("returns null and writes nothing when the entry is not the user's", async () => {
    const p = ports(false, []);
    expect(await rateEntry(p, 1, 9, "good", "web", {}, NOW)).toBeNull();
    expect(p.reviews.logReview).not.toHaveBeenCalled();
  });

  it("grades, reschedules every due language row and logs one review", async () => {
    const p = ports(true, [
      { translationId: 10, srsDueDate: NOW },
      { translationId: 11, srsDueDate: null },
    ]);
    const written = await rateEntry(p, 1, 9, "good", "web", {}, NOW);
    expect(p.vocabulary.setDifficulty).toHaveBeenCalledWith(9, 1, "normal");
    expect([...(written?.keys() ?? [])]).toEqual([10, 11]);
    expect(p.reviews.logReview).toHaveBeenCalledWith(1, 9, "web", { rating: "good" });
  });

  it("keeps the state each row started from, so a channel can tell the word moved up", async () => {
    const p = ports(true, [{ translationId: 10, srsDueDate: NOW }]);
    const written = await rateEntry(p, 1, 9, "good", "web", {}, NOW);
    expect(written?.get(10)).toMatchObject({ interval: 1, reviewCount: 1, previous: { interval: 1, reviewCount: 0 } });
  });

  it("leaves a row that is practice-ahead untouched on a good rating", async () => {
    const p = ports(true, [{ translationId: 10, srsDueDate: new Date("2026-12-01T00:00:00Z"), srsReviewCount: 2 }]);
    const written = await rateEntry(p, 1, 9, "good", "web", {}, NOW);
    expect(written?.size).toBe(0);
    expect(p.vocabulary.updateSrsState).not.toHaveBeenCalled();
  });

  // @business A word saved today and recalled today starts being learned — it is not "practice ahead".
  it("schedules the first recall of a never-rated word, even before its first due date", async () => {
    const p = ports(true, [{ translationId: 10, srsDueDate: new Date("2026-11-08T12:00:00Z") }]);
    const written = await rateEntry(p, 1, 9, "good", "web", {}, NOW);
    expect(written?.get(10)).toMatchObject({ interval: 1, reviewCount: 1 });
  });

  it("keeps the word's grade when a practice-ahead rating changes nothing, so a starred word stays starred", async () => {
    const p = ports(true, [{ translationId: 10, srsDueDate: new Date("2026-12-01T00:00:00Z"), srsReviewCount: 2 }]);
    const written = await rateEntry(p, 1, 9, "easy", "web", {}, NOW);
    expect(written?.size).toBe(0);
    expect(p.vocabulary.setDifficulty).not.toHaveBeenCalled();
    expect(p.reviews.logReview).toHaveBeenCalledWith(1, 9, "web", { rating: "easy" });
  });

  it("still grades a practice-ahead word rated hard, because that rating pulls it closer", async () => {
    const p = ports(true, [{ translationId: 10, srsDueDate: new Date("2026-12-01T00:00:00Z"), srsReviewCount: 2 }]);
    await rateEntry(p, 1, 9, "hard", "web", {}, NOW);
    expect(p.vocabulary.setDifficulty).toHaveBeenCalledWith(9, 1, "hard");
  });
});
