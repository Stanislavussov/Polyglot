/**
 * Spec — the picture of a short route:
 * 1. A stone for every day, each higher than the one before, the last at the hut.
 * 2. The learner stands at the foot on the first day, higher with every day walked, at the hut once it is over.
 */
import { SHORT_PLAN_DAYS } from "@polyglot/core/short-plan";
import { describe, expect, it } from "vitest";
import { routeDays, routePoint } from "./short-route";

describe.each(SHORT_PLAN_DAYS)("a route of %i days", (days) => {
  it("has a stone for every day, each higher", () => {
    const { stones } = routeDays({ days, day: 1, over: false });
    const heights = stones.map(({ at }) => at[1]);
    expect(stones).toHaveLength(days);
    expect(stones.at(-1)?.at).toEqual(routePoint(1));
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
  });

  it("has the learner where they are", () => {
    const first = routeDays({ days, day: 1, over: false });
    expect(first.here).toEqual(routePoint(0));
    expect(first.stones.some(({ walked }) => walked)).toBe(false);
    const third = routeDays({ days, day: 3, over: false });
    expect(third.stones.filter(({ walked }) => walked)).toHaveLength(2);
    expect(third.here).toEqual(third.stones[1].at);
    const last = routeDays({ days, day: days, over: true });
    expect(last.here).toEqual(routePoint(1));
    expect(last.stones.every(({ walked }) => walked)).toBe(true);
  });
});
