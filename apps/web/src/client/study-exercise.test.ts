/**
 * Spec — one question of a lesson:
 * 1. It is answered once; the second tap of a double one neither answers the next question nor leaves this one.
 * 2. "Check" waits for a whole answer: every word placed, every thing sorted, the marked part changed.
 * 3. "My answer fits too" counts at once, whether or not the message leaves; one that did not leave is said.
 */
import type { Exercise } from "@polyglot/core/study";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStudyExercise } from "./study-exercise";

let now = 0;
const onAnswered = vi.fn();
const onClaimed = vi.fn();
const onNext = vi.fn();
const complain = vi.fn();
const base = { id: "l1/1", reason: "r1" };
const choice: Exercise = { ...base, kind: "choose", prompt: "I ___", answer: "go", wrong: ["goes", "gone"] };

/** Shown long enough to be read. */
function open(exercise: Exercise) {
  const screen = createStudyExercise(
    { clock: { now: () => now } },
    { exercise, lang: "en", complain, onAnswered, onClaimed, onNext },
  );
  now += 400;
  return screen;
}

beforeEach(() => vi.resetAllMocks());

describe("a question of a lesson", () => {
  it("takes a double tap for one", () => {
    const early = open(choice);
    now -= 100;
    expect(early.choose("go")).toBe(false);
    now += 100;
    expect(early.choose("goes")).toBe(true);
    expect(early.choose("go")).toBe(false);
    expect(early.get()).toMatchObject({ given: "goes", verdict: "other" });
    expect(early.goOn()).toBe(false);
    now += 400;
    expect(early.goOn()).toBe(true);
    expect(onAnswered.mock.calls).toEqual([["goes"]]);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("is checked once the answer is whole", () => {
    const order = open({ ...base, kind: "order", tiles: ["I", "go", "home"], accept: ["I go home"] });
    order.place(order.tiles.slice(1));
    expect(order.check()).toBe(false);
    order.place(order.tiles.toSorted((a, b) => a.index - b.index));
    expect(order.check()).toBe(true);

    const fix = open({ ...base, kind: "fix", prompt: "I [goes] home", accept: ["go"] });
    expect(fix.get().typed).toBe("goes");
    expect(fix.ready()).toBe(false);
    fix.type("go");
    expect(fix.ready()).toBe(true);

    const sort = open({
      ...base,
      kind: "sort",
      groups: ["x", "y"],
      items: [
        { text: "a", group: 0 },
        { text: "b", group: 1 },
      ],
    });
    sort.sort(1, 1);
    expect(sort.ready()).toBe(false);
    sort.sort(0, 1);
    expect(sort.check()).toBe(true);
    expect(onAnswered).toHaveBeenLastCalledWith("11");
  });

  it("counts the learner's word at once and says when the message did not leave", async () => {
    complain.mockRejectedValue(new Error("offline"));
    const screen = open(choice);
    screen.choose("goes");
    screen.claim();
    expect(screen.get()).toMatchObject({ claimed: true, failed: false });
    expect(onClaimed).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.get()).toMatchObject({ claimed: false, failed: true }));
    expect(complain).toHaveBeenCalledWith("mine", "goes");
  });
});
