import { describe, expect, it } from "vitest";
import { DEFAULT_CONVERSATION_CONFIG } from "../conversation/conversation-config.js";
import {
  acceptsLessonChunks,
  channelFits,
  checkLessonAllowance,
  findEchoes,
  LESSON_MAX_MIN,
  lessonOrder,
  roleForChannel,
} from "./lesson-rules.js";

type Line = {
  id: number;
  role: "user" | "assistant";
  text: string;
  offsetMs: number | null;
  durationMs: number | null;
};

function line(id: number, role: Line["role"], text: string, offsetMs: number, durationMs = 3000): Line {
  return { id, role, text, offsetMs, durationMs };
}

describe("lessonOrder", () => {
  it("lays the lesson out by when each line was said, whichever transcription came back first", () => {
    const lines = [
      line(1, "user", "second", 5000),
      line(2, "assistant", "first", 1000),
      line(3, "user", "third", 9000),
    ];
    expect(lessonOrder(lines).map((l) => l.text)).toEqual(["first", "second", "third"]);
  });

  it("keeps lines without a time in the order they were saved", () => {
    const lines = [
      { id: 2, role: "user" as const, text: "b", offsetMs: null, durationMs: null },
      { id: 1, role: "user" as const, text: "a", offsetMs: null, durationMs: null },
    ];
    expect(lessonOrder(lines).map((l) => l.text)).toEqual(["a", "b"]);
  });
});

describe("findEchoes", () => {
  it("finds the teacher's words that the learner's microphone picked up from the speakers", () => {
    const lines = [
      line(1, "assistant", "So what did you do at the weekend?", 10_000, 3000),
      line(2, "user", "what did you do at the weekend", 10_200, 2800),
    ];
    expect(findEchoes(lines)).toEqual([2]);
  });

  it("keeps a learner's own answer that shares a few words with the teacher's question", () => {
    const lines = [
      line(1, "assistant", "What did you do at the weekend?", 10_000, 3000),
      line(2, "user", "At the weekend I went to the mountains with my brother", 13_500, 4000),
    ];
    expect(findEchoes(lines)).toEqual([]);
  });

  it("keeps a short reply said over the teacher, like a yes", () => {
    const lines = [
      line(1, "assistant", "Yes, and then you say it again, yes?", 10_000, 3000),
      line(2, "user", "yes", 11_000, 500),
    ];
    expect(findEchoes(lines)).toEqual([]);
  });

  it("keeps the learner repeating the teacher's phrase later, on purpose", () => {
    const lines = [
      line(1, "assistant", "Repeat after me: I have been working here for two years", 10_000, 4000),
      line(2, "user", "I have been working here for two years", 20_000, 3000),
    ];
    expect(findEchoes(lines)).toEqual([]);
  });

  it("matches across differences in case and punctuation", () => {
    const lines = [
      line(1, "assistant", "Привет! Как дела, всё хорошо?", 1000, 2000),
      line(2, "user", "привет как дела всё хорошо", 1100, 2000),
    ];
    expect(findEchoes(lines)).toEqual([2]);
  });
});

describe("channels", () => {
  it("records the teacher's track as the teacher and the microphone as the learner", () => {
    expect(roleForChannel("teacher")).toBe("assistant");
    expect(roleForChannel("me")).toBe("user");
    expect(roleForChannel("room")).toBe("user");
  });

  it("accepts two tracks only from a tab or a screen, and the room only from the microphone", () => {
    expect(channelFits("tab", "teacher")).toBe(true);
    expect(channelFits("screen", "me")).toBe(true);
    expect(channelFits("tab", "room")).toBe(false);
    expect(channelFits("mic", "room")).toBe(true);
    expect(channelFits("mic", "teacher")).toBe(false);
    expect(channelFits(null, "me")).toBe(false);
  });
});

describe("acceptsLessonChunks", () => {
  const startedAt = new Date("2026-12-21T10:00:00Z");

  it("takes lines for the whole length of a long lesson", () => {
    const at = new Date(startedAt.getTime() + (LESSON_MAX_MIN * 60 - 1) * 1000);
    expect(acceptsLessonChunks({ kind: "lesson", status: "live", startedAt }, at)).toBe(true);
  });

  it("stops taking lines once the recording has run past the cap, or the lesson is over", () => {
    const late = new Date(startedAt.getTime() + (LESSON_MAX_MIN * 60 + 1) * 1000);
    expect(acceptsLessonChunks({ kind: "lesson", status: "live", startedAt }, late)).toBe(false);
    expect(acceptsLessonChunks({ kind: "lesson", status: "ended", startedAt }, startedAt)).toBe(false);
    expect(acceptsLessonChunks({ kind: "talk", status: "live", startedAt }, startedAt)).toBe(false);
  });
});

describe("checkLessonAllowance", () => {
  const config = { lessonsPerMonth: { pro: 8, unlimited: null } };
  const pro = { audienceGroup: "product" as const, subscriptionPlan: "pro" };

  it("gives the dearest plan eight recorded lessons a month", () => {
    expect(checkLessonAllowance(pro, DEFAULT_CONVERSATION_CONFIG, 0)).toEqual({ ok: true, left: 8, limit: 8 });
    expect(checkLessonAllowance(pro, config, 7)).toEqual({ ok: true, left: 1, limit: 8 });
    expect(checkLessonAllowance(pro, config, 8)).toEqual({ ok: false, limit: 8 });
  });

  it("keeps lessons out of every other plan, a new one included", () => {
    for (const plan of ["free", "plus", "brand-new"]) {
      expect(checkLessonAllowance({ audienceGroup: "product", subscriptionPlan: plan }, config, 0)).toEqual({
        ok: false,
        limit: 0,
      });
    }
  });

  it("lets testers, admins and an uncapped plan record as many as they like", () => {
    expect(checkLessonAllowance({ audienceGroup: "tester", subscriptionPlan: "free" }, config, 50)).toEqual({
      ok: true,
      left: null,
      limit: null,
    });
    expect(checkLessonAllowance({ audienceGroup: "product", subscriptionPlan: "unlimited" }, config, 50)).toMatchObject(
      {
        ok: true,
        left: null,
      },
    );
  });
});
