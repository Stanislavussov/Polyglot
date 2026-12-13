/**
 * Spec — the second look at what the transcriber heard (live conversation).
 *
 * 1. The repair model sees the tutor's question and what the learner already said in this
 *    turn, and is told to leave the learner's own mistakes alone.
 * 2. A repair that swaps a word or two is kept.
 * 3. A rewrite is thrown away and the transcript stands: the step smooths, it never re-tells.
 * 4. An answer that changes no word, or says nothing, leaves the transcript exactly as heard.
 * 5. A transcriber that echoes its own hint on silence has heard nothing.
 */
import { describe, expect, it } from "vitest";
import { acceptRepair, buildTranscriptRepairPrompt, isHintEcho } from "./transcript-repair.js";

describe("buildTranscriptRepairPrompt", () => {
  it("gives the model the tutor's question and the earlier part of the turn", () => {
    const prompt = buildTranscriptRepairPrompt({
      heard: "I like stake.",
      lang: "en",
      nativeLang: "ru",
      tutorLine: "What do you like to eat?",
      soFar: "Well, for dinner",
    });
    expect(prompt).toContain("What do you like to eat?");
    expect(prompt).toContain("Well, for dinner");
    expect(prompt).toContain("English");
    expect(prompt).toContain("Russian");
    expect(prompt.trimEnd().endsWith('I like stake.\n"""')).toBe(true);
  });

  it("forbids correcting the learner's own mistakes", () => {
    const prompt = buildTranscriptRepairPrompt({ heard: "I goed there.", lang: "en", nativeLang: "ru" });
    expect(prompt).toMatch(/never fix the learner's own mistakes/i);
    expect(prompt).not.toContain("Tutor's previous line");
  });
});

describe("acceptRepair", () => {
  it("keeps a repair that swaps one mis-heard word", () => {
    expect(acceptRepair("I like to eat stake with rise.", "I like to eat stake with rice.")).toBe(
      "I like to eat stake with rice.",
    );
  });

  it("keeps a repair of a one-word answer", () => {
    expect(acceptRepair("Pitsa.", "Pizza.")).toBe("Pizza.");
  });

  it("throws away a rewrite and keeps what was heard", () => {
    const heard = "Yesterday I go to cinema with my friend.";
    expect(acceptRepair(heard, "Yesterday my friend and I went to the cinema together.")).toBe(heard);
  });

  it("throws away an answer that finishes or cuts the learner's sentence", () => {
    const heard = "When I was a child";
    expect(acceptRepair(heard, "When I was a child I lived in a small town near the sea.")).toBe(heard);
    expect(acceptRepair("I think that it is very good idea for me.", "Good idea.")).toBe(
      "I think that it is very good idea for me.",
    );
  });

  it("leaves the transcript as heard when no word changed or nothing came back", () => {
    expect(acceptRepair("i goed there", "I goed there.")).toBe("i goed there");
    expect(acceptRepair("I goed there.", "  ")).toBe("I goed there.");
  });
});

describe("isHintEcho", () => {
  it("spots a transcriber repeating its own hint instead of speech", () => {
    const hint = "Transcribe exactly what the speaker says, word for word. Never correct the speaker.";
    expect(isHintEcho("Transcribe exactly what the speaker says, word for word.", hint)).toBe(true);
    expect(isHintEcho("never correct the speaker", hint)).toBe(true);
  });

  it("lets real speech through, even short", () => {
    const hint = "Transcribe exactly what the speaker says, word for word. Never correct the speaker.";
    expect(isHintEcho("Yes.", hint)).toBe(false);
    expect(isHintEcho("I never correct my brother.", hint)).toBe(false);
  });
});
