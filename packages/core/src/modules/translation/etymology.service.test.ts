import { describe, expect, it } from "vitest";
import { isEtymologyEligible } from "./etymology.service.js";

describe("isEtymologyEligible", () => {
  it("offers etymology for a word or phrase, in the learner's own language too", () => {
    expect(isEtymologyEligible("word")).toBe(true);
    expect(isEtymologyEligible("phrase")).toBe(true);
  });

  it("withholds it for sentences and unclassified input", () => {
    expect(isEtymologyEligible("sentence")).toBe(false);
    expect(isEtymologyEligible(undefined)).toBe(false);
  });
});
