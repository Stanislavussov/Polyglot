/**
 * Spec — the review screen, whatever draws it:
 * 1. A grade shows the next card folded; the deck is told which words it already dealt.
 * 2. A grade within the double tap that opened the answer is not a grade.
 * 3. A second press while the first is under way does nothing.
 * 4. A word deleted elsewhere is skipped; any other failure is shown and can be tried again.
 * 5. A removed word can be brought back; one already gone leaves nothing to undo.
 * 6. The word asked for opens first, and only it is marked as picked; a deleted one falls back to the deck.
 * 7. A stage of the day ends at the number the plan wants, is dealt anew before that, and goes on where it was left.
 * 8. A new word counts for the plan once it is known, an old one by any answer.
 * 9. A front setting flips at once and flips back when it could not be saved.
 * 10. The screen says which picture it shows, so that no renderer decides it again.
 */
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import type { ReviewCard, ReviewState } from "../lib/types";
import type { Haptics } from "./ports";
import type { Practice } from "./practice";
import { createReview, frontHas, type ReviewApi, type ReviewOptions, reviewScreen, speaks } from "./review";

const card = (entryId: number): ReviewCard => ({
  entryId,
  ahead: false,
  front: {
    headword: `word${entryId}`,
    synonyms: [],
    example: null,
    hint: null,
    available: { hint: true, synonyms: false, example: false },
  },
  detail: {
    id: entryId,
    original: `word${entryId}`,
    sourceLang: "de",
    emoji: null,
    createdAt: "2026-12-26T00:00:00Z",
    translations: [],
    inputType: "word",
    nativeMeaning: null,
    difficulty: null,
    sourceUsage: null,
    details: [],
    etymology: null,
    etymologyEligible: false,
  },
  audio: { langs: ["de"], access: "ok" },
});
const dealt = (entryId: number | null, more: Partial<ReviewState> = {}): ReviewState => ({
  card: entryId === null ? null : card(entryId),
  dueCount: 1,
  ...more,
});
const gone = () => new ApiError(404, { code: "not_found" });

function setup(options: ReviewOptions = {}, kept: { task: string; seen: number[] } | null = null) {
  let clock = 1000;
  const api = {
    reviewNext: vi.fn<ReviewApi["reviewNext"]>().mockResolvedValue(dealt(1)),
    reviewCard: vi.fn<ReviewApi["reviewCard"]>().mockImplementation(async (id) => dealt(id)),
    rate: vi.fn<ReviewApi["rate"]>().mockResolvedValue(dealt(2)),
    removeEntry: vi.fn<ReviewApi["removeEntry"]>().mockResolvedValue(undefined),
    restoreEntry: vi.fn<ReviewApi["restoreEntry"]>().mockResolvedValue(undefined),
    cardFront: vi.fn<ReviewApi["cardFront"]>().mockResolvedValue({ hint: false, synonyms: true, example: true }),
    setCardFront: vi.fn<ReviewApi["setCardFront"]>().mockResolvedValue({ hint: false, synonyms: true, example: true }),
  };
  const practiceStep = vi.fn<Practice["step"]>();
  const haptic = vi.fn<Haptics["play"]>();
  const shownToday = { write: vi.fn() };
  const review = createReview(
    {
      api,
      haptics: { play: haptic },
      practice: { step: practiceStep },
      clock: { now: () => clock },
      today: { read: <T>() => kept as T | null, write: shownToday.write },
    },
    options,
  );
  return { review, api, practiceStep, haptic, shownToday, wait: (ms: number) => (clock += ms) };
}

describe("the review screen", () => {
  it("goes on to the next card, folded, and tells the deck what it dealt", async () => {
    const { review, api, practiceStep, haptic } = setup();
    api.rate.mockResolvedValueOnce(dealt(2, { stageUp: "known" }));
    await review.start();
    review.reveal();
    expect(review.get().revealed).toBe(true);

    await review.rate("good");

    expect(api.rate).toHaveBeenCalledWith(1, "good", [1], {
      dictionary: undefined,
      unlearnt: undefined,
      learnt: undefined,
    });
    expect(review.get()).toMatchObject({
      dealt: { card: { entryId: 2 } },
      cardSeq: 2,
      revealed: false,
      busy: false,
      session: { cards: 1, recalled: 1, up: 1 },
      lastStageUp: { word: "word1", stage: "known" },
    });
    expect(haptic).toHaveBeenCalledWith("tap");
    expect(practiceStep.mock.calls).toEqual([["cards", "started"]]);
  });

  it("reports the round as finished when the deck is empty, and deals another one", async () => {
    const { review, api, practiceStep } = setup({ dictionary: 7 });
    await review.start();
    api.rate.mockResolvedValueOnce(dealt(null));
    await review.rate("again");
    expect(practiceStep).toHaveBeenLastCalledWith("cards", "finished");
    expect(review.get().session).toEqual({ cards: 1, recalled: 0, up: 0 });

    await review.anotherRound();
    expect(api.reviewNext).toHaveBeenLastCalledWith([], expect.objectContaining({ dictionary: 7 }));
    expect(review.get().seen).toEqual([]);
  });

  it("does not take the second half of a double tap for a grade", async () => {
    const { review, api, wait } = setup();
    await review.start();
    review.reveal();
    wait(399);
    review.rateByTap("good");
    expect(api.rate).not.toHaveBeenCalled();
    wait(1);
    review.rateByTap("good");
    expect(api.rate).toHaveBeenCalledTimes(1);
  });

  it("does one thing at a time", async () => {
    const { review, api } = setup();
    await review.start();
    await Promise.all([review.rate("good"), review.rate("easy"), review.remove()]);
    expect(api.rate).toHaveBeenCalledTimes(1);
    expect(api.removeEntry).not.toHaveBeenCalled();
  });

  it("skips a word deleted elsewhere", async () => {
    const { review, api } = setup();
    await review.start();
    api.rate.mockRejectedValueOnce(gone());
    api.reviewNext.mockResolvedValueOnce(dealt(3));
    await review.rate("good");
    expect(api.reviewNext).toHaveBeenLastCalledWith([1], expect.anything());
    expect(review.get()).toMatchObject({ failed: false, dealt: { card: { entryId: 3 } }, session: { cards: 0 } });
  });

  it("shows any other failure and tries again", async () => {
    const { review, api, practiceStep } = setup();
    api.reviewNext.mockRejectedValueOnce(new Error("offline"));
    await review.start();
    expect(review.get()).toMatchObject({ failed: true, busy: false, dealt: null });
    await review.retry();
    expect(review.get()).toMatchObject({ failed: false, dealt: { card: { entryId: 1 } } });

    api.rate.mockRejectedValueOnce(new ApiError(500, {}));
    await review.rate("good");
    expect(review.get()).toMatchObject({ failed: true, busy: false });
    expect(practiceStep).not.toHaveBeenCalled();
  });

  it("removes a word and brings it back", async () => {
    const { review, api } = setup();
    await review.start();
    api.reviewNext.mockResolvedValueOnce(dealt(2));
    await review.remove();
    expect(review.get()).toMatchObject({ removed: { entryId: 1, word: "word1" }, dealt: { card: { entryId: 2 } } });
    await review.undo();
    expect(api.restoreEntry).toHaveBeenCalledWith(1);
    expect(review.get()).toMatchObject({ removed: null, dealt: { card: { entryId: 1 } } });
  });

  it("offers no way back for a word that was already gone", async () => {
    const { review, api } = setup();
    await review.start();
    api.removeEntry.mockRejectedValueOnce(gone());
    await review.remove();
    expect(review.get()).toMatchObject({ removed: null, failed: false });
  });

  it("opens with the word asked for and marks only that one", async () => {
    const { review } = setup({ entry: 9 });
    await review.start();
    expect(review.get()).toMatchObject({ picked: true, dealt: { card: { entryId: 9 } } });
    await review.rate("good");
    expect(review.get().picked).toBe(false);
  });

  it("falls back to the deck when the word asked for is gone", async () => {
    const { review, api } = setup({ entry: 9 });
    api.reviewCard.mockRejectedValueOnce(gone());
    await review.start();
    expect(review.get().dealt?.card?.entryId).toBe(1);
  });
});

describe("a stage of the day", () => {
  it("ends at once with the number the plan wants", async () => {
    const { review, practiceStep } = setup({ task: "review" });
    await review.start();
    review.planWants(2);
    review.planWants(50);
    await review.rate("again");
    expect(review.get().dealt?.card?.entryId).toBe(2);
    await review.rate("good");
    expect(review.get().dealt?.card).toBeNull();
    expect(practiceStep).toHaveBeenLastCalledWith("cards", "finished");
  });

  it("counts the answers given before the plan was known", async () => {
    const { review } = setup({ task: "review" });
    await review.start();
    await review.rate("good");
    review.planWants(2);
    await review.rate("good");
    expect(review.get().dealt?.card).not.toBeNull();
    await review.rate("good");
    expect(review.get().dealt?.card).toBeNull();
  });

  it("counts a new word only once it is known", async () => {
    const { review, api } = setup({ task: "learn" });
    await review.start();
    expect(api.reviewNext).toHaveBeenCalledWith([], expect.objectContaining({ unlearnt: true, learnt: undefined }));
    review.planWants(1);
    await review.rate("again");
    expect(review.get().dealt?.card).not.toBeNull();
    await review.rate("hard");
    expect(review.get().dealt?.card).toBeNull();
  });

  it("is dealt anew when the words run out before the plan has enough", async () => {
    const { review, api } = setup({ task: "review" });
    await review.start();
    review.planWants(5);
    api.rate.mockResolvedValueOnce(dealt(null));
    await review.rate("good");
    expect(api.reviewNext).toHaveBeenLastCalledWith([], expect.objectContaining({ learnt: true }));
    expect(review.get()).toMatchObject({ seen: [], dealt: { card: { entryId: 1 } } });
  });

  it("goes on where it was left, and forgets another stage's words", async () => {
    const same = setup({ task: "review" }, { task: "review", seen: [4, 5] });
    await same.review.start();
    expect(same.api.reviewNext).toHaveBeenCalledWith([4, 5], expect.anything());
    await same.review.rate("good");
    expect(same.shownToday.write).toHaveBeenLastCalledWith("web.path.cards", { task: "review", seen: [4, 5, 1] });

    const other = setup({ task: "learn" }, { task: "review", seen: [4, 5] });
    expect(other.review.get().seen).toEqual([]);
  });

  it("keeps nothing for a plain review", async () => {
    const { review, shownToday } = setup({}, { task: "review", seen: [4] });
    expect(review.get().seen).toEqual([]);
    await review.start();
    await review.rate("good");
    expect(shownToday.write).not.toHaveBeenCalled();
  });
});

describe("the front settings", () => {
  it("flips at once, then redraws the card it stands on", async () => {
    const { review, api } = setup();
    api.reviewNext.mockResolvedValueOnce({ ...dealt(1), card: { ...card(1), ahead: true } });
    await review.start();
    review.reveal();
    await review.setFrontPanel(true);
    review.setFrontField("hint", true);
    expect(review.get().frontFields?.hint).toBe(true);
    await vi.waitFor(() => expect(api.reviewCard).toHaveBeenCalledWith(1));
    await Promise.resolve();
    expect(review.get()).toMatchObject({
      revealed: true,
      frontOpen: true,
      cardSeq: 1,
      dealt: { card: { ahead: true } },
    });
  });

  it("flips back and says so when it could not be saved", async () => {
    const { review, api } = setup();
    await review.start();
    await review.setFrontPanel(true);
    api.setCardFront.mockRejectedValueOnce(new Error("offline"));
    review.setFrontField("hint", true);
    await vi.waitFor(() => expect(review.get().notice).toBe("web.common.error"));
    expect(review.get().frontFields?.hint).toBe(false);
  });

  it("closes the panel when the settings did not load", async () => {
    const { review, api } = setup();
    api.cardFront.mockRejectedValueOnce(new Error("offline"));
    await review.setFrontPanel(true);
    expect(review.get()).toMatchObject({ frontOpen: false, notice: "web.common.error" });
  });

  it("knows what the card has to show and to say", () => {
    expect([frontHas(card(1), "hint"), frontHas(card(1), "example"), frontHas(null, "hint")]).toEqual([
      true,
      false,
      false,
    ]);
    expect([speaks(card(1), "de"), speaks(card(1), "cs"), speaks(null, "de")]).toEqual([true, false, false]);
  });
});

describe("which picture the screen shows", () => {
  const at = (change: object) => ({ ...setup().review.get(), ...change });

  it.each([
    ["loading", at({}), undefined, false, false],
    ["failed", at({ failed: true, dealt: dealt(1) }), undefined, false, false],
    ["card", at({ dealt: dealt(1) }), undefined, true, false],
    ["empty", at({ dealt: dealt(null) }), undefined, true, false],
    ["empty", at({ dealt: dealt(null) }), "learn", false, false],
    ["stageEnd", at({ dealt: dealt(null) }), "review", false, false],
    ["stageEnd", at({ dealt: dealt(null), seen: [1] }), undefined, true, false],
    ["done", at({ dealt: dealt(null), seen: [1] }), undefined, false, false],
    // A day gone by is gone through for its own sake: it leads neither to picking words nor on with the plan.
    ["done", at({ dealt: dealt(null) }), undefined, true, true],
    ["done", at({ dealt: dealt(null), seen: [1] }), undefined, true, true],
  ] as const)("%s", (screen, state, task, onPlan, ofDay) => {
    expect(reviewScreen(state, { task, onPlan, ofDay })).toBe(screen);
  });
});
