import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONVERSATION_CONFIG } from "./conversation-config.js";
import { isStaleSession, STALE_SESSION_MS } from "./conversation-setup.js";
import { checkConversationMinutes, monthStartUtc, resolveMinutesAllowance, shouldWrapUp } from "./minutes.js";
import { answerMistake, RESOLVE_STREAK, recordMistakeAnswer } from "./mistake-review.js";
import { keepLocatableIssues, type OralIssue } from "./oral-check.js";
import { topMistakes, trimReview } from "./review.js";
import { estimateSpeechSec, splitSentences, stripStressMarks, wavDurationSec } from "./speech-text.js";
import { sentenceAround, writtenMistakes } from "./written-mistakes.js";

const learner = (plan: string, audienceGroup: "product" | "tester" = "product") => ({
  audienceGroup,
  subscriptionPlan: plan,
});

describe("conversation minutes", () => {
  const config = DEFAULT_CONVERSATION_CONFIG;
  const now = new Date("2026-12-09T12:00:00Z");
  const trial = (start: string, end: string, status: "active" | "canceled" = "active") => ({
    status,
    createdAt: new Date(start),
    currentPeriodEnd: new Date(end),
  });
  const decide = (plan: string, usedSec: number, t: ReturnType<typeof trial> | null = null, group?: "tester") =>
    checkConversationMinutes(resolveMinutesAllowance(learner(plan, group), config, t, now), usedSec);

  it("counts down a paid plan's monthly pool from the first of the month", () => {
    const allowance = resolveMinutesAllowance(learner("plus"), config, null, now);
    expect(allowance).toEqual({ limitMin: 60, window: "month", since: new Date("2026-12-01T00:00:00Z") });
    expect(decide("plus", 600)).toEqual({ ok: true, remainingSec: 3000 });
  });

  it("gives free one short call for good, counted from the end of the trial week", () => {
    const ended = trial("2026-11-01T00:00:00Z", "2026-11-08T00:00:00Z", "canceled");
    expect(resolveMinutesAllowance(learner("free"), config, ended, now)).toEqual({
      limitMin: 3,
      window: "once",
      since: new Date("2026-11-08T00:00:00Z"),
    });
    expect(decide("free", 180, ended)).toEqual({ ok: false, limitMin: 3, window: "once" });
  });

  it("counts a free call from the beginning of time for a learner who never had a trial", () => {
    expect(resolveMinutesAllowance(learner("free"), config, null, now).since.getTime()).toBe(0);
  });

  it("caps the whole trial week, not a month of the top tier", () => {
    const live = trial("2026-12-05T00:00:00Z", "2026-12-12T00:00:00Z");
    expect(resolveMinutesAllowance(learner("pro"), config, live, now)).toEqual({
      limitMin: config.trialMinutes,
      window: "trial",
      since: new Date("2026-12-05T00:00:00Z"),
    });
    expect(decide("pro", config.trialMinutes * 60, live)).toEqual({
      ok: false,
      limitMin: config.trialMinutes,
      window: "trial",
    });
  });

  it("gives an unpriced plan nothing, so a new plan never gets the expensive path by omission", () => {
    expect(decide("enterprise", 0)).toEqual({ ok: false, limitMin: 0, window: "month" });
  });

  it("lets testers and unlimited plans talk without a cap", () => {
    expect(decide("free", 10_000, null, "tester")).toEqual({ ok: true, remainingSec: null });
    expect(decide("unlimited", 10_000)).toEqual({ ok: true, remainingSec: null });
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
