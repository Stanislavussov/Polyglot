/**
 * Spec — the second look at what the transcriber heard (live conversation).
 *
 * The learner's mistakes are what the tutor shows them, so the second look may only undo the
 * recogniser's slips, never the learner's.
 *
 * 1. The repair model sees the topic, the call so far, the tutor's question and what the learner
 *    already said in this turn, and is told to leave the learner's own mistakes alone.
 * 2. It names each fix (heard → meant, and why); the transcript is never re-written whole.
 * 3. A fix is kept when it sounds like what was heard: a garbled name ("Barsa Lona" →
 *    "Barcelona"), a word that makes no sense ("rise" → "rice"), a native word in its own
 *    alphabet.
 * 4. A fix that looks like a grammar correction is refused: another ending, a short function
 *    word, a word added or dropped, a different word that does not sound alike, a long span.
 * 5. A fix for words the transcript does not hold, or too many fixes, change nothing.
 *    A name that differs only in its ending ("Reks" → "Rex") is left as heard: it looks exactly
 *    like a grammar ending, and a missed name costs less than a hidden mistake.
 * 6. A transcriber that echoes its own hint on silence has heard nothing.
 */
import { describe, expect, it } from "vitest";
import {
  applyRepairs,
  buildTranscriptRepairPrompt,
  isHintEcho,
  refuseFix,
  type TranscriptFix,
} from "./transcript-repair.js";

const fix = (heard: string, meant: string, kind: TranscriptFix["kind"] = "misheard"): TranscriptFix => ({
  heard,
  meant,
  kind,
});

describe("buildTranscriptRepairPrompt", () => {
  it("gives the model the call so far, the tutor's question and the earlier part of the turn", () => {
    const prompt = buildTranscriptRepairPrompt({
      heard: "I like stake.",
      lang: "en",
      nativeLang: "ru",
      topic: "Food",
      recent: [
        { role: "assistant", text: "Where did you travel last summer?" },
        { role: "user", text: "I was in Barcelona." },
      ],
      tutorLine: "What do you like to eat?",
      soFar: "Well, for dinner",
    });
    expect(prompt).toContain("Food");
    expect(prompt).toContain("Learner: I was in Barcelona.");
    expect(prompt).toContain("What do you like to eat?");
    expect(prompt).toContain("Well, for dinner");
    expect(prompt).toContain("English");
    expect(prompt).toContain("Russian");
    expect(prompt.trimEnd().endsWith('I like stake.\n"""')).toBe(true);
  });

  it("asks for names and nonsense words only, and forbids correcting the learner's own mistakes", () => {
    const prompt = buildTranscriptRepairPrompt({ heard: "I goed there.", lang: "en", nativeLang: "ru" });
    expect(prompt).toMatch(/names of people, cities/i);
    expect(prompt).toMatch(/never list the learner's own mistakes/i);
    expect(prompt).not.toContain("Tutor's previous line");
    expect(prompt).not.toContain("The call so far");
  });
});

describe("refuseFix", () => {
  it.each([
    ["a garbled city name", fix("Barsa Lona", "Barcelona", "name")],
    ["a garbled person's name", fix("Jack Lean", "Jacqueline", "name")],
    ["a mis-heard word in a phrase", fix("eat rise", "eat rice")],
    ["a one-word answer", fix("Pitsa", "Pizza")],
    ["a word glued apart", fix("to day", "today")],
    ["a native word in its own alphabet", fix("kartoshka", "картошка", "native")],
  ])("keeps %s", (_name, candidate) => {
    expect(refuseFix(candidate)).toBeNull();
  });

  it.each([
    ["another tense", fix("I go", "I went"), "not_alike"],
    ["a made-up past form", fix("goed", "went"), "not_alike"],
    ["another ending", fix("she have", "she has"), "ending"],
    ["a plural", fix("childs", "children"), "ending"],
    ["a case ending, even on a name", fix("в Москва", "в Москве", "name"), "ending"],
    ["a preposition", fix("in Monday", "on Monday"), "short_word"],
    ["an article", fix("a apple", "an apple"), "short_word"],
    ["an added article", fix("to cinema", "to the cinema"), "adds_or_drops"],
    ["a dropped word", fix("I very like", "I like"), "adds_or_drops"],
    ["a better word that does not sound alike", fix("I did a photo", "I took a photo"), "not_alike"],
    ["a whole clause", fix("yesterday I go to cinema with friend", "yesterday I went to the cinema"), "too_long"],
  ])("refuses %s", (_name, candidate, reason) => {
    expect(refuseFix(candidate)).toBe(reason);
  });
});

describe("applyRepairs", () => {
  it("swaps a mis-heard word in place and keeps the learner's mistakes and punctuation", () => {
    const result = applyRepairs("Yesterday I eat steak with rise, it was good.", [fix("rise", "rice.")]);
    expect(result.text).toBe("Yesterday I eat steak with rice, it was good.");
    expect(result.applied).toHaveLength(1);
  });

  it("repairs a name across a comma the recogniser put in", () => {
    expect(applyRepairs("I live in Barsa, Lona now.", [fix("Barsa Lona", "Barcelona", "name")]).text).toBe(
      "I live in Barcelona now.",
    );
  });

  it("matches whole words only, whatever the case", () => {
    expect(applyRepairs("Paris is nice. I like rise.", [fix("Rise", "rice")]).text).toBe("Paris is nice. I like rice.");
    expect(applyRepairs("Sunrise is early.", [fix("rise", "rice")]).text).toBe("Sunrise is early.");
  });

  it("keeps the good fixes and reports the refused ones", () => {
    const result = applyRepairs("She have a friend called Mikel.", [
      fix("She have", "She has"),
      fix("Mikel", "Michael", "name"),
    ]);
    expect(result.text).toBe("She have a friend called Michael.");
    expect(result.refused).toEqual([{ fix: fix("She have", "She has"), reason: "ending" }]);
  });

  it("changes nothing for a fix the transcript does not hold", () => {
    const result = applyRepairs("I goed there.", [fix("Barsa Lona", "Barcelona", "name")]);
    expect(result.text).toBe("I goed there.");
    expect(result.refused[0]?.reason).toBe("not_found");
  });

  it("stops after a few fixes", () => {
    const result = applyRepairs("Tomas and Maryja met Petro and Olena.", [
      fix("Tomas", "Thomas", "name"),
      fix("Maryja", "Maria", "name"),
      fix("Petro", "Pedro", "name"),
      fix("Olena", "Elena", "name"),
    ]);
    expect(result.applied).toHaveLength(3);
    expect(result.refused.at(-1)?.reason).toBe("too_many");
  });

  it("leaves the transcript exactly as heard when there is nothing to fix", () => {
    expect(applyRepairs("i goed there", [])).toEqual({ text: "i goed there", applied: [], refused: [] });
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
