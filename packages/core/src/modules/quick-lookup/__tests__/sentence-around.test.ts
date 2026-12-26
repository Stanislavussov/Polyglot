/** Spec: the sentence around a word is found, whole when it is short enough to send. */
import { describe, expect, it } from "vitest";
import { sentenceAround } from "../sentence-around.js";

describe("sentenceAround", () => {
  const around = (text: string, word: string) => {
    const start = text.indexOf(word);
    return sentenceAround(text, start, start + word.length);
  };
  it.each([
    ["the one that holds it", "First one. Every pod gets an IP.  Last one.", "pod", "Every pod gets an IP."],
    ["over line breaks in the page's code", "Every\n    pod gets\n an IP.", "pod", "Every pod gets an IP."],
    ["both, when the selection spans two", "One cat. Two dogs. Three.", "cat. Two", "One cat. Two dogs."],
    ["all there is without a full stop", "Pod lifecycle", "Pod", "Pod lifecycle"],
  ])("finds %s", (_name, text, word, expected) => {
    expect(around(text, word)).toBe(expected);
  });

  it("cuts a very long one around the word", () => {
    const text = `${"before ".repeat(100)}pod ${"after ".repeat(100)}`;
    const found = around(text, "pod");
    expect(found).toContain("before pod after");
    expect(found.length).toBeLessThanOrEqual(300);
  });
});
