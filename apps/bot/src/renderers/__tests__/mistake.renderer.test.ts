import { t } from "@polyglot/core";
import { describe, expect, it } from "vitest";
import {
  renderMistakeAnswer,
  renderMistakeQuestion,
  renderMistakeVerdict,
  renderTalkReview,
} from "../mistake.renderer.js";

const mistake = {
  context: "I like <b>tags</b> & go there yesterday.",
  fragment: "go",
  correction: "went",
  category: "tense",
  explanation: "Past events take the past tense.",
  example: "",
};

describe("mistake card", () => {
  it("underlines the wrong part of the learner's own sentence and escapes the rest", () => {
    const text = renderMistakeQuestion(mistake, "en");
    expect(text).toContain("I like &lt;b&gt;tags&lt;/b&gt; &amp; <u>go</u> there yesterday.");
    expect(text).not.toContain("went");
  });

  it("shows the sentence plain when the fragment is no longer in it", () => {
    expect(renderMistakeQuestion({ ...mistake, fragment: "goes" }, "en")).toContain("«I like &lt;b&gt;tags");
  });

  it("adds the fix and why on the back, leaving out an empty example", () => {
    const text = renderMistakeAnswer(mistake, "en");
    expect(text).toContain("✅ <b>went</b>\nPast events take the past tense.");
    expect(text).not.toContain("<i>");
  });

  it("labels the example, so it does not read as a second correction", () => {
    const text = renderMistakeAnswer({ ...mistake, example: "I went home." }, "en");
    expect(text).toContain(`${t("grammarCheckExampleLabel", "en")} <i>I went home.</i>`);
  });

  it("names the outcome of an answer", () => {
    expect(renderMistakeVerdict({ resolved: true, streak: 3 }, "en")).toBe(t("mistakeFixed", "en"));
    expect(renderMistakeVerdict({ resolved: false, streak: 0 }, "en")).toBe(t("mistakeAgain", "en"));
    expect(renderMistakeVerdict({ resolved: false, streak: 2 }, "en")).toBe(
      t("mistakeStreak", "en", { streak: 2, total: 3 }),
    );
  });
});

describe("call review message", () => {
  it("lists the mistakes to fix under the summary", () => {
    const text = renderTalkReview({ summary: "We talked <a lot>." }, [{ fragment: "go", correction: "went" }], "en");
    expect(text).toContain("We talked &lt;a lot&gt;.");
    expect(text).toContain("• <s>go</s> → <b>went</b>");
  });

  it("praises a call without mistakes", () => {
    expect(renderTalkReview({ summary: "" }, [], "en")).toContain(t("talkReviewNoMistakes", "en"));
  });
});
