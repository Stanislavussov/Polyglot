/**
 * Spec — checking an answer without a model (Task 102):
 * 1. Case, spaces, punctuation, the kind of apostrophe and a full or short form never make an answer wrong.
 * 2. A slip of the finger in the stem is taken as close; one in the ending, where the form being learned is, is not.
 * 3. A lost diacritic is close.
 * 4. Nothing given is no answer.
 * 5. Mixing is the same for the same exercise and never leaves the order it was written in.
 */
import { describe, expect, it } from "vitest";
import { grade, gradeText } from "./grade.js";
import { contentHash, mixed } from "./order.js";
import type { Exercise } from "./types.js";

describe("a written answer", () => {
  it.each([
    ["was crossing", ["was crossing"], "right"],
    ["  Was  Crossing. ", ["was crossing"], "right"],
    ["didn’t know", ["did not know"], "right"],
    ["He'd already left", ["He had already left"], "right"],
    ["she'd help", ["she would help"], "right"],
    ["While I was tidying my room I found a letter", ["While I was tidying my room, I found a letter."], "right"],
    ["He said he can't come", ["He said he cannot come."], "right"],
    ["was corssing", ["was crossing"], "close"],
    ["it was recieved", ["it was received"], "close"],
    ["it was receive", ["it was received"], "other"],
    ["was cross", ["was crossing"], "other"],
    ["crossed", ["was crossing"], "other"],
    ["came", ["come"], "other"],
    ["", ["was"], "other"],
    [" . ", ["was"], "other"],
  ] as const)("%j against %j is %s", (answer, accept, verdict) => {
    expect(gradeText("en", answer, accept)).toBe(verdict);
  });

  it("takes a lost diacritic for close", () => {
    expect(gradeText("cs", "carka", ["čárka"])).toBe("close");
    expect(gradeText("cs", "čárka", ["čárka"])).toBe("right");
  });
});

describe("each kind", () => {
  const base = { id: "l1/1", reason: "r1" };
  const cases: [Exercise, string, string][] = [
    [{ ...base, kind: "choose", prompt: "I ___", answer: "fell", wrong: ["falls", "fall"] }, "fell", "falls"],
    [
      {
        ...base,
        kind: "sort",
        groups: ["a", "b"],
        items: [
          { text: "x", group: 0 },
          { text: "y", group: 1 },
        ],
      },
      "01",
      "11",
    ],
    [
      { ...base, kind: "order", tiles: ["we", "stopped", "when"], accept: ["When we stopped"] },
      "when we stopped",
      "we when stopped",
    ],
    [
      { ...base, kind: "join", from: ["'I'm late.'"], start: "He said", accept: ["He said he was late."] },
      "he was late",
      "he is late",
    ],
  ];
  it.each(cases)("%j", (exercise, right, other) => {
    expect(grade("en", exercise, right)).toBe("right");
    expect(grade("en", exercise, other)).toBe("other");
  });
});

describe("mixing and versions", () => {
  it("mixes the same way every time, and always mixes", () => {
    for (const seed of ["a", "b", "c", "d", "e", "f"]) {
      const once = mixed(["1", "2", "3"], seed);
      expect(mixed(["1", "2", "3"], seed)).toEqual(once);
      expect(once).not.toEqual(["1", "2", "3"]);
      expect([...once].sort()).toEqual(["1", "2", "3"]);
    }
  });

  it("gives one hash whatever the order of the keys, and another for another text", () => {
    expect(contentHash({ a: 1, b: [2] })).toBe(contentHash({ b: [2], a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });
});
