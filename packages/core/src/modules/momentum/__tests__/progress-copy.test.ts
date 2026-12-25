import { describe, expect, it } from "vitest";
import { t } from "../../i18n/i18n.js";
import type { ProgressView } from "../progress.service.js";
import { renderProgressLadder } from "../progress-copy.js";

const VIEW: ProgressView = {
  milestone: { target: 50, remaining: 6 },
  day: { done: false, reviews: 2, target: 5 },
  week: { met: false, days: 2, target: 4 },
  goal: "day",
};

describe("renderProgressLadder", () => {
  it("renders the milestone, today's cards and the band's nearest step", () => {
    const copy = renderProgressLadder(VIEW, "warming", "en");

    expect(copy.lines).toEqual([
      t("progressGoalMilestone", "en", { target: 50, remaining: 6 }),
      t("progressGoalDayTodo", "en", { reviews: 2, target: 5 }),
    ]);
    expect(copy.nearest).toBe(t("progressGoalDayWarming", "en"));
  });

  it("names no next step once nothing is left to do", () => {
    const done = { ...VIEW, day: { ...VIEW.day, done: true }, goal: null };

    expect(renderProgressLadder(done, "steady", "en").nearest).toBeNull();
  });
});
