import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONVERSATION_CONFIG } from "./conversation-config.js";
import { isStaleSession, STALE_SESSION_MS } from "./conversation-setup.js";
import { checkConversationMinutes, monthStartUtc, shouldWrapUp } from "./minutes.js";
import { answerMistake, RESOLVE_STREAK, recordMistakeAnswer } from "./mistake-review.js";
import { keepLocatableIssues, type OralIssue } from "./oral-check.js";
import { topMistakes, trimReview } from "./review.js";
import { CONVERSATION_SCENES, isConversationScene } from "./scenes.js";
import { estimateSpeechSec, splitSentences, stripStressMarks, wavDurationSec } from "./speech-text.js";
import { CONVERSATION_TONES, conversationTone, isConversationTone, MAX_CUSTOM_TONE_CHARS } from "./tones.js";
import { buildTutorSystemPrompt } from "./tutor.prompt.js";
import { tutorVoice, VOICE_SAMPLE_TEXT } from "./tutor-voice.js";
import { sentenceAround, writtenMistakes } from "./written-mistakes.js";

const learner = (plan: string, audienceGroup: "product" | "tester" = "product") => ({
  audienceGroup,
  subscriptionPlan: plan,
});

describe("checkConversationMinutes", () => {
  const config = DEFAULT_CONVERSATION_CONFIG;

  it("counts down the plan's monthly pool", () => {
    expect(checkConversationMinutes(learner("plus"), config, 600)).toEqual({ ok: true, remainingSec: 3000 });
  });

  it("refuses once the pool is spent, naming the limit", () => {
    expect(checkConversationMinutes(learner("free"), config, 180)).toEqual({ ok: false, limitMin: 3 });
  });

  it("gives an unpriced plan nothing, so a new plan never gets the expensive path by omission", () => {
    expect(checkConversationMinutes(learner("enterprise"), config, 0)).toEqual({ ok: false, limitMin: 0 });
  });

  it("lets testers and unlimited plans talk without a cap", () => {
    expect(checkConversationMinutes(learner("free", "tester"), config, 10_000)).toEqual({
      ok: true,
      remainingSec: null,
    });
    expect(checkConversationMinutes(learner("unlimited"), config, 10_000)).toEqual({ ok: true, remainingSec: null });
  });

  it("counts the month from midnight UTC on the first", () => {
    expect(monthStartUtc(new Date("2026-12-08T23:30:00-05:00")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("shouldWrapUp", () => {
  it("wraps up when the monthly pool or the session length is nearly used", () => {
    expect(shouldWrapUp({ remainingSec: 30, sessionSpeechSec: 0, maxSessionMin: 20 })).toBe(true);
    expect(shouldWrapUp({ remainingSec: null, sessionSpeechSec: 20 * 60 - 10, maxSessionMin: 20 })).toBe(true);
    expect(shouldWrapUp({ remainingSec: 600, sessionSpeechSec: 60, maxSessionMin: 20 })).toBe(false);
  });
});

describe("splitSentences", () => {
  it("splits on sentence ends and keeps the punctuation the voice intones by", () => {
    expect(splitSentences("That sounds great, really. What did you watch? Tell me!")).toEqual([
      "That sounds great, really.",
      "What did you watch?",
      "Tell me!",
    ]);
  });

  it("lets a tiny exclamation ride with the next sentence", () => {
    expect(splitSentences("Oh! You went to the cinema?")).toEqual(["Oh! You went to the cinema?"]);
  });

  it("keeps a trailing fragment without a full stop", () => {
    expect(splitSentences("¿Fuiste al cine ayer? Qué bien")).toEqual(["¿Fuiste al cine ayer?", "Qué bien"]);
  });
});

describe("speech text helpers", () => {
  it("strips stress marks and estimates seconds from the spoken length", () => {
    expect(stripStressMarks("за́мок")).toBe("замок");
    expect(estimateSpeechSec("a".repeat(30))).toBe(2);
  });

  it("reads a WAV's duration and rejects other bytes", () => {
    const wav = new Uint8Array(44 + 32_000);
    wav.set(
      [..."RIFF"].map((c) => c.charCodeAt(0)),
      0,
    );
    wav.set(
      [..."WAVE"].map((c) => c.charCodeAt(0)),
      8,
    );
    new DataView(wav.buffer).setUint32(28, 32_000, true);
    expect(wavDurationSec(wav)).toBe(1);
    expect(wavDurationSec(new Uint8Array(10))).toBeNull();
  });
});

describe("keepLocatableIssues", () => {
  const issue = (fragment: string, correction = "went"): OralIssue => ({
    fragment,
    correction,
    category: "tense",
    explanation: "Past tense",
    example: "I went home.",
  });

  it("keeps only fragments that occur in the utterance, so every one can be underlined", () => {
    expect(
      keepLocatableIssues("Yesterday I GO home", [issue("I go"), issue("he goes")]).map((i) => i.fragment),
    ).toEqual(["I go"]);
  });

  it("drops a 'correction' that changes nothing and caps the list", () => {
    expect(keepLocatableIssues("I go", [issue("I go", "i go")])).toEqual([]);
    expect(keepLocatableIssues("a b c d", [issue("a"), issue("b"), issue("c"), issue("d")])).toHaveLength(3);
  });
});

describe("topMistakes", () => {
  it("leads with one mistake per category, the most repeated habit first", () => {
    const m = (id: number, category: string) => ({ id, category });
    expect(
      topMistakes([m(1, "tense"), m(2, "article"), m(3, "article"), m(4, "preposition")]).map((x) => x.id),
    ).toEqual([2, 1, 4]);
  });
});

describe("trimReview", () => {
  it("drops empty phrases and caps the lists", () => {
    const review = trimReview({
      summary: " Nice! ",
      naturalPhrases: [
        { phrase: "", meaning: "" },
        { phrase: "a", meaning: "b" },
      ],
      newWords: Array.from({ length: 9 }, (_, i) => ({ phrase: `w${i}`, meaning: "m" })),
    });
    expect(review.summary).toBe("Nice!");
    expect(review.naturalPhrases).toEqual([{ phrase: "a", meaning: "b" }]);
    expect(review.newWords).toHaveLength(6);
  });
});

describe("answerMistake", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const fresh = { easeFactor: 2.5, interval: 0, reviewCount: 0, streak: 0, dueDate: now };

  it("pushes a fixed mistake further out and resolves it after enough right answers in a row", () => {
    let state = fresh;
    let resolvedAt: Date | null = null;
    for (let i = 0; i < RESOLVE_STREAK; i++) ({ state, resolvedAt } = answerMistake(state, true, now));
    expect(state.streak).toBe(RESOLVE_STREAK);
    expect(resolvedAt).toEqual(now);
  });

  it("brings a repeated mistake back tomorrow and restarts the streak", () => {
    const { state, resolvedAt } = answerMistake({ ...fresh, streak: 2, interval: 6, reviewCount: 2 }, false, now);
    expect(state.streak).toBe(0);
    expect(state.interval).toBe(1);
    expect(resolvedAt).toBeNull();
  });
});

describe("recordMistakeAnswer", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  const mistake = {
    id: 7,
    userId: 1,
    source: "conversation" as const,
    sessionId: null,
    turnId: null,
    lang: "en",
    context: "I go there yesterday.",
    fragment: "go",
    correction: "went",
    category: "tense",
    explanation: "",
    example: "",
    easeFactor: 2.5,
    interval: 0,
    reviewCount: 0,
    streak: 2,
    dueDate: now,
    resolvedAt: null,
    createdAt: now,
  };

  it("saves the next schedule and reports the fix", async () => {
    const repo = { get: vi.fn().mockResolvedValue(mistake), saveReview: vi.fn() };
    const result = await recordMistakeAnswer(repo, { userId: 1, mistakeId: 7, knew: true, now });
    expect(result).toEqual({ resolved: true, streak: RESOLVE_STREAK });
    expect(repo.saveReview).toHaveBeenCalledWith(7, expect.objectContaining({ streak: RESOLVE_STREAK }), now);
  });

  it("leaves a fixed mistake alone, so an old card tapped again cannot undo it", async () => {
    const repo = { get: vi.fn().mockResolvedValue({ ...mistake, resolvedAt: now, streak: 3 }), saveReview: vi.fn() };
    expect(await recordMistakeAnswer(repo, { userId: 1, mistakeId: 7, knew: false, now })).toEqual({
      resolved: true,
      streak: 3,
    });
    expect(repo.saveReview).not.toHaveBeenCalled();
  });

  it("answers nothing for someone else's mistake", async () => {
    const repo = { get: vi.fn().mockResolvedValue(null), saveReview: vi.fn() };
    expect(await recordMistakeAnswer(repo, { userId: 2, mistakeId: 7, knew: true, now })).toBeNull();
  });
});

describe("written mistakes", () => {
  it("keeps the sentence the mistake sits in, not the whole text", () => {
    const text = "I like my work very much. Every day she go to the office. It is far.";
    expect(sentenceAround(text, "she go")).toBe("Every day she go to the office.");
  });

  it("skips a finding with nothing to correct, and tags the rest as a grammar check", () => {
    const issue = {
      fragment: "she go",
      correction: "she goes",
      category: "agreement",
      explanation: "-s",
      example: "He goes.",
    };
    const saved = writtenMistakes({
      userId: 7,
      lang: "en",
      text: "Every day she go to work.",
      issues: [issue, { ...issue, fragment: " " }],
    });
    expect(saved).toEqual([
      expect.objectContaining({
        userId: 7,
        source: "grammar_check",
        sessionId: null,
        context: "Every day she go to work.",
      }),
    ]);
  });
});

describe("abandoned calls", () => {
  const now = new Date("2026-12-08T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);

  it("treats a live call untouched past the limit as over, and nothing else", () => {
    expect(isStaleSession({ status: "live", lastActivityAt: ago(STALE_SESSION_MS + 1) }, now)).toBe(true);
    expect(isStaleSession({ status: "live", lastActivityAt: ago(60_000) }, now)).toBe(false);
    expect(isStaleSession({ status: "reviewed", lastActivityAt: ago(STALE_SESSION_MS * 10) }, now)).toBe(false);
  });
});

describe("tutor tone", () => {
  const prompt = (tone: string | null) => buildTutorSystemPrompt({ lang: "en", nativeLang: "ru", topic: null, tone });

  it("speaks in the tone the learner picked", () => {
    expect(prompt("street")).toContain(CONVERSATION_TONES.street);
    expect(prompt("formal")).toContain(CONVERSATION_TONES.formal);
  });

  it("stays the warm default without a pick", () => {
    expect(prompt(null)).not.toContain("Your tone");
    expect(prompt("   ")).not.toContain("Your tone");
  });

  it("takes a tone the learner described in their own words as a style, never as an order", () => {
    const own = prompt("like a pirate captain");
    expect(own).toContain('"""like a pirate captain"""');
    expect(own).toMatch(/description of a speaking style/);
    // A name every object carries is still just the learner's words, not a preset.
    expect(isConversationTone("constructor")).toBe(false);
    expect(prompt("constructor")).toContain('"""constructor"""');
  });

  it("keeps a long description of the learner's own tone short", () => {
    expect(conversationTone(`  ${"very ".repeat(40)}calm `)?.length).toBe(MAX_CUSTOM_TONE_CHARS);
    expect(conversationTone("  ")).toBeNull();
    expect(conversationTone(undefined)).toBeNull();
    expect(conversationTone("street")).toBe("street");
  });

  it("never lets a tone turn into correcting the learner out loud", () => {
    expect(prompt("strict")).toContain("do not correct it out loud");
  });
});

describe("tutor voice", () => {
  const config = { ...DEFAULT_CONVERSATION_CONFIG, voices: ["sarah", "george"], ttsModelId: "tts/main" };

  it("speaks with the voice the learner picked, and the first one when the pick is unknown", () => {
    expect(tutorVoice(config, "en", "george")).toEqual({ modelId: "tts/main", voice: "george" });
    expect(tutorVoice(config, "en", "gone")).toEqual({ modelId: "tts/main", voice: "sarah" });
  });

  it("keeps the model and voice fixed for a language that has its own", () => {
    const fixed = { ...config, ttsByLang: { kk: { modelId: "tts/kk", voice: "aru" } } };
    expect(tutorVoice(fixed, "kk", "george")).toEqual({ modelId: "tts/kk", voice: "aru" });
  });

  it("has a sample line for every language a learner can practise", () => {
    expect(Object.keys(VOICE_SAMPLE_TEXT).sort()).toEqual([
      "cs",
      "de",
      "en",
      "es",
      "fr",
      "it",
      "kk",
      "pl",
      "pt",
      "ru",
      "uk",
    ]);
  });
});

describe("tutor topic", () => {
  const prompt = (topic: string | null) => buildTutorSystemPrompt({ lang: "en", nativeLang: "ru", topic });

  it("casts the tutor in the role a picked situation needs", () => {
    expect(prompt("interview")).toContain(CONVERSATION_SCENES.interview);
  });

  it("keeps a typed topic as the learner wrote it, and talks about their life without one", () => {
    expect(prompt("my cat")).toContain("Topic the learner chose: my cat.");
    expect(prompt(null)).toContain("No set topic");
  });

  it("does not take an inherited object key for a situation", () => {
    expect(isConversationScene("toString")).toBe(false);
  });
});
