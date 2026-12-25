import { describe, expect, it } from "vitest";
import { renewalOffReport } from "./renewal-off";

/** @business Leaving a paid plan asks why; an answer reaches the team as feedback, silence sends nothing. */
describe("renewalOffReport", () => {
  it("sends nothing when the learner leaves without a word", () => {
    expect(renewalOffReport("Plus", null, "  \n")).toBeNull();
  });

  it("names the plan and the picked reason", () => {
    expect(renewalOffReport("Plus", "tooExpensive", "")).toEqual({
      type: "other",
      area: "plan",
      description: "Turned off the renewal of Plus. Reason: too expensive.",
    });
  });

  it("keeps the learner's own words, with or without a picked reason", () => {
    expect(renewalOffReport("Pro", "other", " Нет чешского ")?.description).toBe(
      "Turned off the renewal of Pro. Reason: something else.\n\nНет чешского",
    );
    expect(renewalOffReport("Pro", null, "Bye")?.description).toBe(
      "Turned off the renewal of Pro. Reason: not picked.\n\nBye",
    );
  });
});
