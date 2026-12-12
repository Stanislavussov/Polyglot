import { describe, expect, it, vi } from "vitest";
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
  openConversation,
  takeLearnerTurn,
} from "./conversation.service.js";
import { DEFAULT_CONVERSATION_CONFIG } from "./conversation-config.js";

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
      const turn = { id: nextId++, sessionId, role, text, createdAt: new Date() };
      turns.push(turn);
      return { ...turn };
    }),
    updateTurnText: vi.fn(async (id, text) => {
      const turn = turns.find((t) => t.id === id);
      if (turn) turn.text = text;
    }),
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
  lang: "en",
  topic: "Films",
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
  turnEnd?: { complete: boolean; reason: string } | Error;
  issues?: { fragment: string; correction: string }[];
  reply?: string;
}

function setup(script: AiScript = {}) {
  const repos = memoryRepos();
  const generateObject = vi.fn(async (prompt: string) => {
    if (prompt.includes("finished their turn")) {
      if (script.turnEnd instanceof Error) throw script.turnEnd;
      return script.turnEnd ?? { complete: true, reason: "complete" };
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
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, sttModelId: "openai/whisper-large-v3" };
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
      .mockResolvedValueOnce({ text: "Hello.", seconds: 1, costUsd: null, generationId: null });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);

    expect(vi.mocked(t.ai.transcribe).mock.calls.map(([request]) => request.modelId)).toEqual([
      "new/stt",
      "proven/stt",
    ]);
    expect(vi.mocked(t.ai.transcribe).mock.calls[1]?.[0]).toMatchObject({ language: "en" });
    expect(t.events[0]).toMatchObject({ type: "heard", text: "Hello." });
  });

  it("sends the keep-mistakes hint only to transcribers that read it, so a turn costs one request", async () => {
    const t = setup();
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, sttModelId: "elevenlabs/scribe-v2" };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(vi.mocked(t.ai.transcribe)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(t.ai.transcribe).mock.calls[0]?.[0]).not.toHaveProperty("prompt");
  });

  it("voices the reply without waiting for a slow mistake check", async () => {
    const t = setup({ issues: [{ fragment: "I go", correction: "I went" }] });
    let releaseCheck: () => void = () => undefined;
    const slowCheck = new Promise<void>((resolve) => {
      releaseCheck = resolve;
    });
    const objects = t.deps.ai.generateObject;
    t.deps.ai.generateObject = (async (prompt: string, ...rest: unknown[]) => {
      if (prompt.includes("Find their real mistakes")) await slowCheck;
      return (objects as (...args: unknown[]) => Promise<unknown>)(prompt, ...rest);
    }) as typeof objects;

    const turn = takeLearnerTurn(t.deps, t.ctx, { ...audio, final: true }, t.emit);
    await vi.waitFor(() => expect(t.events.some((e) => e.type === "say")).toBe(true), { timeout: 400 });
    releaseCheck();
    await turn;
    const types = t.events.map((e) => e.type);
    expect(types.indexOf("say")).toBeLessThan(types.indexOf("mistakes"));
  });

  it("hears each language with the transcriber picked for it", async () => {
    const t = setup();
    t.ctx.session = { ...t.ctx.session, lang: "kk" };
    t.ctx.config = { ...DEFAULT_CONVERSATION_CONFIG, sttModelId: "general/stt", sttModelByLang: { kk: "kazakh/stt" } };
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(vi.mocked(t.ai.transcribe).mock.calls[0]?.[0]).toMatchObject({ modelId: "kazakh/stt", language: "kk" });
  });

  it("keeps the transcriber's sound tags out of the transcript", async () => {
    const t = setup({ heard: "[muffled speech] I like trading." });
    await takeLearnerTurn(t.deps, t.ctx, audio, t.emit);
    expect(t.events[0]).toMatchObject({ type: "heard", text: "I like trading." });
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
