import { describe, expect, it } from "vitest";
import { applyTalkEvent, dropLastTutorLine, markMistakes, type TalkLine, type TalkMistake } from "./talk-transcript";

const goed: TalkMistake = {
  id: 1,
  fragment: "goed",
  correction: "went",
  category: "tense",
  explanation: "Irregular.",
  example: "I went.",
};

describe("talk transcript", () => {
  it("adds the learner's words, their mistakes and the tutor's sentences in order", () => {
    let lines: TalkLine[] = [];
    lines = applyTalkEvent(lines, { type: "heard", turnId: 2, text: "I goed home" });
    lines = applyTalkEvent(lines, { type: "mistakes", turnId: 2, items: [goed] });
    lines = applyTalkEvent(lines, { type: "say", turnId: 3, text: "Oh, you went home!", audio: null });
    lines = applyTalkEvent(lines, { type: "say", turnId: 3, text: "Why?", audio: null });
    expect(lines).toEqual([
      { turnId: 2, role: "user", text: "I goed home", mistakes: [goed] },
      { turnId: 3, role: "assistant", text: "Oh, you went home! Why?", mistakes: [] },
    ]);
  });

  it("grows the learner's line on a continuation and drops the tutor line they talked over", () => {
    let lines: TalkLine[] = [
      { turnId: 2, role: "user", text: "I like it because", mistakes: [] },
      { turnId: 3, role: "assistant", text: "Why?", mistakes: [] },
    ];
    lines = applyTalkEvent(lines, { type: "heard", turnId: 2, text: "I like it because it is green" });
    expect(lines).toEqual([{ turnId: 2, role: "user", text: "I like it because it is green", mistakes: [] }]);
    expect(dropLastTutorLine([{ turnId: 3, role: "assistant", text: "Hi", mistakes: [] }])).toEqual([]);
  });

  it("marks each mistake where it was said, once, and leaves the rest plain", () => {
    expect(markMistakes("Yesterday I goed home", [goed])).toEqual([
      { text: "Yesterday I ", mistake: null },
      { text: "goed", mistake: goed },
      { text: " home", mistake: null },
    ]);
    const overlapping = { ...goed, id: 2, fragment: "goed home" };
    expect(markMistakes("I goed home", [goed, overlapping]).filter((part) => part.mistake)).toHaveLength(1);
    expect(markMistakes("All fine", [goed])).toEqual([{ text: "All fine", mistake: null }]);
  });
});
