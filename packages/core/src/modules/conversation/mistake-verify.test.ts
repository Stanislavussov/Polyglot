import { describe, expect, it } from "vitest";
import { keepConfirmed } from "./mistake-verify.js";
import type { OralIssue } from "./oral-check.js";

const issue = (fragment: string): OralIssue => ({
  fragment,
  correction: "x",
  category: "grammar",
  explanation: "",
  example: "",
});

describe("keepConfirmed", () => {
  it("keeps only the mistakes confirmed as real", () => {
    const kept = keepConfirmed([issue("a"), issue("b")], {
      verdicts: [
        { number: 1, real: false },
        { number: 2, real: true },
      ],
    });
    expect(kept.map((i) => i.fragment)).toEqual(["b"]);
  });

  it("drops a mistake with no verdict or with contradicting ones", () => {
    const kept = keepConfirmed([issue("a"), issue("b")], {
      verdicts: [
        { number: 2, real: true },
        { number: 2, real: false },
      ],
    });
    expect(kept).toEqual([]);
  });
});
