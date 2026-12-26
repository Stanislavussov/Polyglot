import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ConversationRepository,
  ConversationSession,
  ConversationTurn,
} from "../../ports/conversation.repository.js";
import type {
  LearningMistake,
  LearningMistakeRepository,
  NewLearningMistake,
} from "../../ports/learning-mistake.repository.js";
import {
  answerLastTurn,
  type ConversationContext,
  type ConversationDeps,
  type ConversationEvent,
  finishConversation,
  forgetRefusedHints,
  openConversation,
  takeLearnerTurn,
} from "./conversation.service.js";
import { DEFAULT_CONVERSATION_CONFIG } from "./conversation-config.js";
import type { TranscriptFix } from "./transcript-repair.js";

function memoryRepos() {
  const turns: ConversationTurn[] = [];
  const mistakes: LearningMistake[] = [];
  let speech = 0;
  let finished: unknown = null;
  let nextId = 1;
  const conversations: ConversationRepository = {
    createSession: vi.fn(),
    getSession: vi.fn(),
    getTurns: vi.fn(async () => turns.map((t) => ({ ...t }))),
    appendTurn: vi.fn(async ({ sessionId, role, text }) => {
      const turn = { id: nextId++, sessionId, role, text, offsetMs: null, durationMs: null, createdAt: new Date() };
      turns.push(turn);
      return { ...turn };
    }),
    updateTurnText: vi.fn(async (id, text) => {
      const turn = turns.find((t) => t.id === id);
      if (turn) turn.text = text;
    }),
    updateTurnRole: vi.fn(),
    deleteTurn: vi.fn(async (id) => {
      turns.splice(
        turns.findIndex((t) => t.id === id),
        1,
      );
    }),
    addSpeech: vi.fn(async (_id, seconds) => {
      speech += seconds;
    }),
    finish: vi.fn(async (_id, input) => {
      finished = input;
    }),
    list: vi.fn(),
    speechSecondsSince: vi.fn(),
    lessonsRecordedSince: vi.fn(),
    claimUnsentReviews: vi.fn(),
  };
  const mistakeRepo: LearningMistakeRepository = {
    addMany: vi.fn(async (rows: NewLearningMistake[]) => {
      const saved = rows.map((row) => ({
        ...row,
        id: nextId++,
        easeFactor: 2.5,
        interval: 0,
        reviewCount: 0,
        streak: 0,
        dueDate: new Date(),
        resolvedAt: null,
        createdAt: new Date(),
      }));
      mistakes.push(...saved);
      return saved;
    }),
    deleteForTurn: vi.fn(async (turnId) => {
      for (let i = mistakes.length - 1; i >= 0; i--) if (mistakes[i]?.turnId === turnId) mistakes.splice(i, 1);
    }),
    listForSession: vi.fn(async () => [...mistakes]),
    get: vi.fn(),
    listDue: vi.fn(),
    countDue: vi.fn(),
    saveReview: vi.fn(),
    list: vi.fn(),
    categoryCounts: vi.fn(),
    totals: vi.fn(),
  };
  return { conversations, mistakeRepo, turns, mistakes, speech: () => speech, finished: () => finished };
}

const session: ConversationSession = {
  id: "s1",
  userId: 7,
  kind: "talk",
  source: null,
  lang: "en",
  topic: "Films",
  tone: null,
  voice: "eve",
  status: "live",
  speechSec: 0,
  review: null,
  startedAt: new Date(),
  endedAt: null,
  lastActivityAt: new Date(),
};

interface AiScript {
  heard?: string;
  turnEnd?: { complete: boolean; reason: string; mayGoOn?: boolean } | Error;
  issues?: { fragment: string; correction: string }[];
  reply?: string;
  /** The stronger model's verdict on each reported mistake; by default all are real. */
  verdicts?: { number: number; real: boolean }[] | Error;
  /** What the second look finds mis-heard; by default nothing. */
  fixes?: TranscriptFix[] | Error;
  /** Holds the second look's answer back until it resolves. */
  repairGate?: Promise<void>;
}

function transcriptIn(prompt: string): string {
  return prompt.split('"""').at(-2)?.trim() ?? "";
}

function setup(script: AiScript = {}) {
  const repos = memoryRepos();
  const generateObject = vi.fn(async (prompt: string) => {
    if (prompt.includes("speech recogniser")) {
      await script.repairGate;
      if (script.fixes instanceof Error) throw script.fixes;
      return { fixes: script.fixes ?? [] };
    }
    if (prompt.includes("finished their turn")) {
      if (script.turnEnd instanceof Error) throw script.turnEnd;
      return script.turnEnd ?? { complete: true, reason: "complete" };
    }
    if (prompt.includes("Decide for each report")) {
      if (script.verdicts instanceof Error) throw script.verdicts;
      return { verdicts: script.verdicts ?? (script.issues ?? []).map((_, i) => ({ number: i + 1, real: true })) };
    }
    if (prompt.includes("Find their real mistakes")) {
      return {
        errors: (script.issues ?? []).map((i) => ({
          ...i,
          category: "tense",
          explanation: "Past.",
          example: "I went.",
        })),
      };
    }
    return { summary: "Well done.", naturalPhrases: [], newWords: [{ phrase: "plot", meaning: "сюжет" }] };
  });
  const ai: ConversationDeps["ai"] = {
    transcribe: vi.fn(async () => ({
      text: script.heard ?? "Yesterday I go to the cinema.",
      seconds: 2,
      costUsd: null,
      generationId: null,
    })),
    generateChat: vi.fn(async () => script.reply ?? "Oh, you went to the cinema! What did you watch?"),
    generateObject: generateObject as ConversationDeps["ai"]["generateObject"],
    generateSpeech: vi.fn(async ({ text }) => ({ bytes: new TextEncoder().encode(text), generationId: null })),
  };
  const deps: ConversationDeps = { ai, conversations: repos.conversations, mistakes: repos.mistakeRepo };
  const ctx: ConversationContext = {
    session,
    userId: 7,
    nativeLang: "ru",
    interfaceLang: "ru",
    config: DEFAULT_CONVERSATION_CONFIG,
    chatModel: "chat",
    reviewModel: "review",
    fallbackModel: null,
    remainingSec: 600,
  };
  const events: ConversationEvent[] = [];
  return { deps, ctx, ai, repos, events, emit: (e: ConversationEvent) => events.push(e) };
}

const audio = { audio: new Uint8Array([1]), durationSec: 2.2, merge: false, final: false };

beforeEach(() => {
  forgetRefusedHints();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("takeLearnerTurn", () => {
  it("shows what was heard, highlights the mistake, then voices the reply sentence by sentence", async () => {
    const t = setup({ issues: [{ fragment: "I go", correction: "I went" }] });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events.map((e) => e.type)).toEqual(["heard", "mistakes", "say", "say", "done"]);
    expect(t.events[0]).toMatchObject({ type: "heard", text: "Yesterday I go to the cinema." });
    expect(t.events[1]).toMatchObject({ type: "mistakes", items: [{ fragment: "I go", correction: "I went" }] });
    expect(t.events[2]).toMatchObject({ type: "say", text: "Oh, you went to the cinema!" });
    expect(t.repos.turns.map((turn) => turn.role)).toEqual(["user", "assistant"]);
    expect(t.repos.mistakes[0]).toMatchObject({
      source: "conversation",
      sessionId: "s1",
      context: "Yesterday I go to the cinema.",
    });
    // 3 s of learner audio (rounded up) + the tutor's line at ~15 chars/s.
    expect(t.repos.speech()).toBe(3 + 4);
    expect(t.events.at(-1)).toMatchObject({ type: "done", wrapUp: false, remainingSec: 600 - 7 });
  });

  it("asks the transcriber to keep mistakes, and falls back to a plain transcript when the hint is refused", async () => {
    const t = setup();
    vi.mocked(t.ai.transcribe)
      .mockRejectedValueOnce(new Error("400 unknown field prompt"))
      .mockResolvedValueOnce({ text: "Hello.", seconds: 1, costUsd: null, generationId: null });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(vi.mocked(t.ai.transcribe).mock.calls[0]?.[0]).toMatchObject({
      prompt: expect.stringContaining("word for word"),
      language: "en",
    });
    expect(vi.mocked(t.ai.transcribe).mock.calls[1]?.[0]).not.toHaveProperty("prompt");
    expect(t.events[0]).toMatchObject({ type: "heard", text: "Hello." });
  });

  it("hears the learner with the proven transcriber when the chosen one fails", async () => {
    const t = setup();
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, sttModelId: "new/stt", sttFallbackModelId: "proven/stt" };
    vi.mocked(t.ai.transcribe)
      .mockRejectedValueOnce(new Error("404 no such model"))
      .mockRejectedValueOnce(new Error("404 no such model"))
      .mockResolvedValueOnce({ text: "Hello.", seconds: 1, costUsd: null, generationId: null });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(vi.mocked(t.ai.transcribe).mock.calls.map(([request]) => request.modelId)).toEqual([
      "new/stt",
      "new/stt",
      "proven/stt",
    ]);
    expect(vi.mocked(t.ai.transcribe).mock.calls[2]?.[0]).toMatchObject({ language: "en" });
    expect(t.events[0]).toMatchObject({ type: "heard", text: "Hello." });
  });

  it("shows the transcript at once, then the repair, and answers the repaired turn", async () => {
    const t = setup({
      heard: "I like to eat steak with rise.",
      fixes: [{ heard: "rise", meant: "rice", kind: "misheard" }],
    });
    await t.repos.conversations.appendTurn({ sessionId: "s1", role: "assistant", text: "What do you like to eat?" });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    const prompts = vi.mocked(t.ai.generateObject).mock.calls.map(([prompt]) => prompt);
    const repair = prompts.find((prompt) => prompt.includes("speech recogniser"));
    expect(repair).toContain("What do you like to eat?");
    expect(repair).toContain("Films");
    expect(vi.mocked(t.ai.generateObject).mock.calls[0]?.[2]).toBe(DEFAULT_CONVERSATION_CONFIG.repairModelId);
    const heard = t.events.filter((e) => e.type === "heard");
    expect(heard).toEqual([
      { type: "heard", turnId: 2, text: "I like to eat steak with rise." },
      { type: "heard", turnId: 2, text: "I like to eat steak with rice." },
    ]);
    expect(t.repos.turns[1]?.text).toBe("I like to eat steak with rice.");
    // The mistake check and the voiced reply that count are the ones on the repaired words.
    expect(t.repos.mistakes.every((m) => m.context === "I like to eat steak with rice.")).toBe(true);
    expect(prompts.filter((prompt) => prompt.includes("Find their real mistakes")).at(-1)).toContain(
      "I like to eat steak with rice.",
    );
    expect(t.events.filter((e) => e.type === "say").length).toBeGreaterThan(0);
  });

  it("starts the reply before the repair has answered", async () => {
    let releaseRepair = (): void => undefined;
    const repairGate = new Promise<void>((resolve) => {
      releaseRepair = resolve;
    });
    const t = setup({ repairGate });
    const turn = takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    await vi.waitFor(() => expect(t.ai.generateChat).toHaveBeenCalled());
    expect(t.events[0]).toMatchObject({ type: "heard", text: "Yesterday I go to the cinema." });
    releaseRepair();
    await turn;
    expect(t.events.filter((e) => e.type === "heard")).toHaveLength(1);
    expect(t.ai.generateChat).toHaveBeenCalledTimes(1);
  });

  it("shows the repair model the part of the turn already heard, and repairs only the new part", async () => {
    const t = setup({ heard: "When I was a child", turnEnd: { complete: false, reason: "unfinished_structure" } });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    vi.mocked(t.ai.transcribe).mockResolvedValue({
      text: "I leaved in Le Viv.",
      seconds: 1,
      costUsd: null,
      generationId: null,
    });
    t.ai.generateObject = vi.fn(async (prompt: string) => {
      if (prompt.includes("speech recogniser")) return { fixes: [{ heard: "Le Viv", meant: "Lviv", kind: "name" }] };
      if (prompt.includes("finished their turn")) return { complete: true, reason: "complete" };
      return { errors: [] };
    }) as ConversationDeps["ai"]["generateObject"];
    await takeLearnerTurn(t.deps, t.ctx, { ...audio, merge: true }, t.emit);

    const repair = vi
      .mocked(t.ai.generateObject)
      .mock.calls.map(([prompt]) => prompt)
      .find((prompt) => prompt.includes("speech recogniser"));
    expect(repair).toContain("When I was a child");
    expect(transcriptIn(repair ?? "")).toBe("I leaved in Le Viv.");
    expect(t.repos.turns[0]?.text).toBe("When I was a child I leaved in Lviv.");
  });

  it.each([
    ["fails", new Error("repair model down")],
    ["corrects the learner's grammar", [{ heard: "I go", meant: "I went", kind: "misheard" as const }]],
    ["adds a missing article", [{ heard: "to cinema", meant: "to the cinema", kind: "misheard" as const }]],
  ])("keeps what was heard when the repair model %s", async (_name, fixes) => {
    const t = setup({ heard: "Yesterday I go to cinema.", fixes });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events.filter((e) => e.type === "heard")).toEqual([
      { type: "heard", turnId: 1, text: "Yesterday I go to cinema." },
    ]);
    expect(t.repos.turns[0]?.text).toBe("Yesterday I go to cinema.");
    expect(t.events.some((e) => e.type === "say")).toBe(true);
    expect(t.ai.generateChat).toHaveBeenCalledTimes(1);
  });

  it("takes the transcript as it is when no repair model is set", async () => {
    const t = setup({ fixes: [{ heard: "cinema", meant: "cinnamon", kind: "misheard" }] });
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, repairModelId: "" };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events[0]).toMatchObject({ type: "heard", text: "Yesterday I go to the cinema." });
    const prompts = vi.mocked(t.ai.generateObject).mock.calls.map(([prompt]) => prompt);
    expect(prompts.some((prompt) => prompt.includes("speech recogniser"))).toBe(false);
  });

  it("hears silence when the transcriber only repeats its own hint", async () => {
    const t = setup({ heard: "Transcribe exactly what the speaker says, word for word." });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events).toEqual([{ type: "wait", reason: "silence" }]);
    expect(t.ai.generateObject).not.toHaveBeenCalled();
  });

  it("stops offering the hint to a transcriber that refused it, so later turns cost one request", async () => {
    const t = setup();
    vi.mocked(t.ai.transcribe).mockRejectedValueOnce(new Error("OpenRouter transcription failed: 400 Bad Request"));
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    const calls = vi.mocked(t.ai.transcribe).mock.calls.map(([request]) => "prompt" in request);
    expect(calls).toEqual([true, false, false]);
  });

  it("keeps offering the hint after a failure that says nothing about the hint", async () => {
    const t = setup();
    vi.mocked(t.ai.transcribe).mockRejectedValueOnce(new Error("AI request timed out after 30000ms"));
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    const calls = vi.mocked(t.ai.transcribe).mock.calls.map(([request]) => "prompt" in request);
    expect(calls).toEqual([true, false, true]);
  });

  it("voices the first sentence while the rest of the reply is still being written", async () => {
    const t = setup();
    let finishReply = () => undefined as void;
    vi.mocked(t.ai.generateChat).mockImplementation(async (_messages, _model, options) => {
      options?.onText?.("Oh, you went to the cinema! What");
      await new Promise<void>((resolve) => {
        finishReply = resolve;
      });
      options?.onText?.("Oh, you went to the cinema! What did you watch?");
      return "Oh, you went to the cinema! What did you watch?";
    });
    const turn = takeLearnerTurn(t.deps, t.ctx, { ...audio, final: true }, t.emit);
    await vi.waitFor(() => expect(t.events.filter((e) => e.type === "say")).toHaveLength(1));
    expect(t.events.find((e) => e.type === "say")).toMatchObject({ text: "Oh, you went to the cinema!" });
    expect(t.events.some((e) => e.type === "done")).toBe(false);

    finishReply();
    await turn;
    expect(t.events.filter((e) => e.type === "say").map((e) => (e.type === "say" ? e.text : ""))).toEqual([
      "Oh, you went to the cinema!",
      "What did you watch?",
    ]);
    expect(t.repos.turns.at(-1)?.text).toBe("Oh, you went to the cinema! What did you watch?");
  });

  it("never accuses a correct sentence: a mistake the stronger model rejects is neither shown nor saved", async () => {
    const t = setup({
      heard: "Don't you speak Czech? I go there yesterday.",
      issues: [
        { fragment: "Don't you speak", correction: "Do you not speak" },
        { fragment: "I go", correction: "I went" },
      ],
      verdicts: [
        { number: 1, real: false },
        { number: 2, real: true },
      ],
    });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events.find((e) => e.type === "mistakes")).toMatchObject({ items: [{ fragment: "I go" }] });
    expect(t.repos.mistakes.map((m) => m.fragment)).toEqual(["I go"]);
    const verify = vi.mocked(t.ai.generateObject).mock.calls.find(([p]) => p.includes("Decide for each report"));
    expect(verify?.[2]).toBe("review");
  });

  it("saves nothing unconfirmed when the second look fails, and still answers", async () => {
    const t = setup({ issues: [{ fragment: "I go", correction: "I went" }], verdicts: new Error("down") });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.repos.mistakes).toEqual([]);
    expect(t.events.map((e) => e.type)).toEqual(["heard", "mistakes", "say", "say", "done"]);
  });

  it("asks for no second look when the check found nothing", async () => {
    const t = setup();
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    const prompts = vi.mocked(t.ai.generateObject).mock.calls.map(([prompt]) => prompt);
    expect(prompts.some((prompt) => prompt.includes("Decide for each report"))).toBe(false);
  });

  it("does not hold the voice back for a slow mistake check", async () => {
    vi.useFakeTimers();
    const t = setup({ issues: [{ fragment: "I go", correction: "I went" }] });
    const original = t.ai.generateObject;
    t.ai.generateObject = vi.fn(async (...args: Parameters<typeof original>) => {
      if (args[0].includes("Find their real mistakes")) await new Promise((resolve) => setTimeout(resolve, 700));
      return original(...args);
    }) as ConversationDeps["ai"]["generateObject"];
    const turn = takeLearnerTurn(t.deps, t.ctx, { ...audio, final: true }, t.emit);
    await vi.advanceTimersByTimeAsync(600);
    expect(t.events.map((e) => e.type)).toEqual(["heard", "say", "say", "done"]);

    await vi.advanceTimersByTimeAsync(100);
    await turn;
    expect(t.events.map((e) => e.type)).toEqual(["heard", "say", "say", "done", "mistakes"]);
  });

  it("hears each language with the transcriber picked for it", async () => {
    const t = setup();
    t.ctx.session = { ...t.ctx.session, lang: "kk" };
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, sttModelId: "general/stt", sttModelByLang: { kk: "kazakh/stt" } };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(vi.mocked(t.ai.transcribe).mock.calls[0]?.[0]).toMatchObject({ modelId: "kazakh/stt", language: "kk" });
  });

  it("waits without calling any model when the phrase stops on a connector", async () => {
    const t = setup({ heard: "Yesterday I went to the cinema and" });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events.map((e) => e.type)).toEqual(["heard", "wait"]);
    expect(t.events[1]).toMatchObject({ reason: "trailing_connector" });
    expect(t.ai.generateChat).not.toHaveBeenCalled();
    expect(t.repos.speech()).toBe(3);
  });

  it("waits when the model says the learner is still thinking, and never voices the drafted reply", async () => {
    const t = setup({ heard: "When I was a child", turnEnd: { complete: false, reason: "unfinished_structure" } });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events.map((e) => e.type)).toEqual(["heard", "wait"]);
    expect(t.repos.turns.map((turn) => turn.role)).toEqual(["user"]);
  });

  it("says when a finished sentence may have a sequel, before the voice, and stays quiet otherwise", async () => {
    const t = setup({ turnEnd: { complete: true, reason: "complete", mayGoOn: true } });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    const types = t.events.map((e) => e.type);
    expect(types.indexOf("may_go_on")).toBeGreaterThan(-1);
    expect(types.indexOf("may_go_on")).toBeLessThan(types.indexOf("say"));

    const sure = setup({ turnEnd: { complete: true, reason: "complete", mayGoOn: false } });
    await takeLearnerTurn(sure.deps, sure.ctx, audio, sure.emit);
    expect(sure.events.some((e) => e.type === "may_go_on")).toBe(false);
  });

  it("voices the first sentence while the end-of-turn check is still running, once", async () => {
    const t = setup({ reply: "Oh, you went to the cinema!" });
    let decide = (): void => undefined;
    const original = t.ai.generateObject;
    t.ai.generateObject = vi.fn(async (...args: Parameters<typeof original>) => {
      if (args[0].includes("finished their turn")) {
        await new Promise<void>((resolve) => {
          decide = resolve;
        });
      }
      return original(...args);
    }) as ConversationDeps["ai"]["generateObject"];
    const turn = takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    await vi.waitFor(() => expect(t.ai.generateSpeech).toHaveBeenCalledTimes(1));
    expect(t.events.some((e) => e.type === "say")).toBe(false);
    decide();
    await turn;
    expect(t.events.filter((e) => e.type === "say")).toHaveLength(1);
    expect(t.ai.generateSpeech).toHaveBeenCalledTimes(1);
  });

  it("does not hold a ready reply back for a slow repair: the line and its mistakes are corrected after", async () => {
    let releaseRepair = (): void => undefined;
    const t = setup({
      heard: "I like steak with rise.",
      fixes: [{ heard: "rise", meant: "rice", kind: "misheard" }],
      repairGate: new Promise<void>((resolve) => {
        releaseRepair = resolve;
      }),
      issues: [{ fragment: "I like", correction: "I love" }],
    });
    const turn = takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    await vi.waitFor(() => expect(t.events.some((e) => e.type === "say")).toBe(true));
    expect(t.events.some((e) => e.type === "corrected")).toBe(false);
    releaseRepair();
    await turn;
    expect(t.events.find((e) => e.type === "corrected")).toMatchObject({ text: "I like steak with rice." });
    expect(t.repos.turns.map((line) => line.role)).toEqual(["user", "assistant"]);
    expect(t.repos.turns[0]?.text).toBe("I like steak with rice.");
    expect(t.repos.mistakes.map((m) => m.context)).toEqual(["I like steak with rice."]);
  });

  it("takes the tutor's own voice from the speaker for silence, but not the learner's words", async () => {
    const line = "Oh, you went to the cinema! What did you watch?";
    const echo = setup({ heard: "you went to the cinema" });
    await echo.repos.conversations.appendTurn({ sessionId: "s1", role: "assistant", text: line });
    await takeLearnerTurn(echo.deps, echo.ctx, { ...audio, over: true }, echo.emit);
    expect(echo.events).toEqual([{ type: "wait", reason: "silence" }]);
    expect(echo.repos.turns).toHaveLength(1);

    const words = setup({ heard: "Wait, what cinema?" });
    await words.repos.conversations.appendTurn({ sessionId: "s1", role: "assistant", text: line });
    await takeLearnerTurn(words.deps, words.ctx, { ...audio, over: true }, words.emit);
    expect(words.events.some((e) => e.type === "say")).toBe(true);
  });

  it("answers when the end-of-turn check itself fails, rather than freezing the call", async () => {
    const t = setup({ turnEnd: new Error("check model down") });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events.some((e) => e.type === "say")).toBe(true);
  });

  it("skips the check when the learner pressed I'm done", async () => {
    const t = setup({ heard: "I want to go to the" });
    await takeLearnerTurn(t.deps, t.ctx, { ...audio, final: true }, t.emit);
    expect(t.events.map((e) => e.type)).toContain("say");
  });

  it("glues the continuation onto the waiting turn and re-checks the whole sentence", async () => {
    const t = setup({ heard: "When I was a child", turnEnd: { complete: false, reason: "unfinished_structure" } });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    t.events.length = 0;
    vi.mocked(t.ai.transcribe).mockResolvedValue({
      text: "I live in Kyiv.",
      seconds: 1,
      costUsd: null,
      generationId: null,
    });
    t.ai.generateObject = vi.fn(async (prompt: string) =>
      prompt.includes("finished their turn") ? { complete: true, reason: "complete" } : { errors: [] },
    ) as ConversationDeps["ai"]["generateObject"];

    await takeLearnerTurn(t.deps, t.ctx, { ...audio, merge: true }, t.emit);

    expect(t.events[0]).toMatchObject({ type: "heard", text: "When I was a child I live in Kyiv." });
    expect(t.repos.turns.map((turn) => [turn.role, turn.text])).toEqual([
      ["user", "When I was a child I live in Kyiv."],
      ["assistant", "Oh, you went to the cinema! What did you watch?"],
    ]);
  });

  it("drops the tutor's line the learner talked over and keeps their words in one turn", async () => {
    const t = setup();
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    vi.mocked(t.ai.transcribe).mockResolvedValue({
      text: "with my sister.",
      seconds: 1,
      costUsd: null,
      generationId: null,
    });

    await takeLearnerTurn(t.deps, t.ctx, { ...audio, merge: true }, t.emit);

    const roles = t.repos.turns.map((turn) => turn.role);
    expect(roles).toEqual(["user", "assistant"]);
    expect(t.repos.turns[0]?.text).toBe("Yesterday I go to the cinema. with my sister.");
    // Two parts of 3 s and the one answer that was heard: the dropped answer costs no minutes.
    expect(t.repos.speech()).toBe(3 + 3 + 4);
  });

  it("treats empty speech as silence and keeps waiting", async () => {
    const t = setup({ heard: "  " });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events).toEqual([{ type: "wait", reason: "silence" }]);
    expect(t.repos.turns).toEqual([]);
  });

  it("asks the tutor to say goodbye when the monthly pool is nearly spent", async () => {
    const t = setup();
    await takeLearnerTurn(t.deps, { ...t.ctx, remainingSec: 20 }, audio, t.emit);

    const messages = vi.mocked(t.ai.generateChat).mock.calls[0]?.[0] ?? [];
    expect(messages.at(-1)?.content).toContain("say goodbye");
    expect(t.events.at(-1)).toMatchObject({ type: "done", wrapUp: true, remainingSec: 13 });
  });

  it("speaks with the proven voice when the chosen voice fails", async () => {
    const t = setup();
    t.ctx.config = {
      ...DEFAULT_CONVERSATION_CONFIG,
      ttsModelId: "new/tts",
      voices: ["nova"],
      ttsFallbackModelId: "proven/tts",
      ttsFallbackVoice: "eve",
    };
    vi.mocked(t.ai.generateSpeech).mockImplementation(async ({ text, modelId }) => {
      if (modelId === "new/tts") throw new Error("404 no such voice");
      return { bytes: new TextEncoder().encode(text), generationId: null };
    });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(t.events.find((e) => e.type === "say")).toMatchObject({ audio: expect.any(Uint8Array) });
    expect(vi.mocked(t.ai.generateSpeech).mock.calls.at(-1)?.[0]).toMatchObject({
      modelId: "proven/tts",
      voice: "eve",
    });
  });

  it("speaks a call that started with a retired voice in today's voice", async () => {
    const t = setup();
    t.ctx.session = { ...t.ctx.session, voice: "retired" };
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, ttsModelId: "new/tts", voices: ["nova"] };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(vi.mocked(t.ai.generateSpeech).mock.calls[0]?.[0]).toMatchObject({ modelId: "new/tts", voice: "nova" });
  });

  it("speaks each language with the model and voice picked for it", async () => {
    const t = setup();
    t.ctx.session = { ...t.ctx.session, lang: "kk" };
    t.ctx.config = {
      ...DEFAULT_CONVERSATION_CONFIG,
      ttsModelId: "general/tts",
      voices: ["nova"],
      ttsByLang: { kk: { modelId: "kazakh/tts", voice: "aru" } },
    };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(vi.mocked(t.ai.generateSpeech).mock.calls[0]?.[0]).toMatchObject({ modelId: "kazakh/tts", voice: "aru" });
  });

  it("still shows the reply as text when the voice fails", async () => {
    const t = setup();
    vi.mocked(t.ai.generateSpeech).mockRejectedValue(new Error("tts down"));
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events.find((e) => e.type === "say")).toMatchObject({ audio: null });
  });
});

describe("openConversation and answerLastTurn", () => {
  it("opens with a voiced greeting", async () => {
    const t = setup({ reply: "Hi! How was your day?" });
    await openConversation(t.deps, t.ctx, t.emit);
    expect(t.events.map((e) => e.type)).toEqual(["say", "done"]);
    expect(t.repos.turns).toMatchObject([{ role: "assistant", text: "Hi! How was your day?" }]);
  });

  it("answers the waiting turn on I'm done, and refuses when the tutor spoke last", async () => {
    const t = setup({ heard: "I want to go to the", issues: [] });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    t.events.length = 0;

    expect(await answerLastTurn(t.deps, t.ctx, t.emit)).toBe(true);
    expect(t.events.map((e) => e.type)).toContain("say");
    expect(await answerLastTurn(t.deps, t.ctx, t.emit)).toBe(false);
  });
});

describe("finishConversation", () => {
  it("writes the review from the transcript and the mistakes", async () => {
    const t = setup({ issues: [{ fragment: "I go", correction: "I went" }] });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    const review = await finishConversation(t.deps, t.ctx);

    expect(review).toEqual({
      summary: "Well done.",
      naturalPhrases: [],
      newWords: [{ phrase: "plot", meaning: "сюжет" }],
    });
    expect(t.repos.finished()).toMatchObject({ status: "reviewed" });
    const reviewPrompt = vi.mocked(t.ai.generateObject).mock.calls.at(-1)?.[0] ?? "";
    expect(reviewPrompt).toContain('"I go" → "I went"');
  });

  it("closes a call where the learner never spoke without paying for a review", async () => {
    const t = setup();
    await openConversation(t.deps, t.ctx, t.emit);
    vi.mocked(t.ai.generateObject).mockClear();

    expect(await finishConversation(t.deps, t.ctx)).toBeNull();
    expect(t.ai.generateObject).not.toHaveBeenCalled();
    expect(t.repos.finished()).toMatchObject({ status: "ended", review: null });
  });
});
