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
import type { ConversationContext, ConversationDeps } from "../conversation/conversation.service.js";
import { DEFAULT_CONVERSATION_CONFIG } from "../conversation/conversation-config.js";
import { finishLesson, type LessonChunk, takeLessonChunk } from "./lesson.service.js";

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
    appendTurn: vi.fn(async ({ sessionId, role, text, offsetMs, durationMs }) => {
      const turn = {
        id: nextId++,
        sessionId,
        role,
        text,
        offsetMs: offsetMs ?? null,
        durationMs: durationMs ?? null,
        createdAt: new Date(),
      };
      turns.push(turn);
      return { ...turn };
    }),
    updateTurnText: vi.fn(),
    updateTurnRole: vi.fn(async (id, role) => {
      const turn = turns.find((t) => t.id === id);
      if (turn) turn.role = role;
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

function lesson(source: ConversationSession["source"]): ConversationSession {
  return {
    id: "l1",
    userId: 7,
    kind: "lesson",
    source,
    lang: "en",
    topic: null,
    tone: null,
    voice: "",
    status: "live",
    speechSec: 0,
    review: null,
    startedAt: new Date(),
    endedAt: null,
    lastActivityAt: new Date(),
  };
}

interface Script {
  /** What the transcriber hears, phrase by phrase. */
  heard?: string[];
  /** Mistakes the check finds in any learner line. */
  issues?: { fragment: string; correction: string }[];
  /** Line numbers the speaker model gives the teacher. */
  teacherLines?: number[] | Error;
}

function setup(source: ConversationSession["source"], script: Script = {}) {
  const repos = memoryRepos();
  const heard = [...(script.heard ?? [])];
  const prompts: string[] = [];
  const generateObject = vi.fn(async (prompt: string) => {
    prompts.push(prompt);
    if (prompt.includes("Decide for each report")) {
      return { verdicts: (script.issues ?? []).map((_, i) => ({ number: i + 1, real: true })) };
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
    if (prompt.includes("Decide who said each line")) {
      if (script.teacherLines instanceof Error) throw script.teacherLines;
      return { teacherLines: script.teacherLines ?? [] };
    }
    return {
      summary: "Good lesson.",
      naturalPhrases: [],
      newWords: [{ phrase: "commute", meaning: "дорога на работу" }],
    };
  });
  const ai: ConversationDeps["ai"] = {
    transcribe: vi.fn(async () => ({ text: heard.shift() ?? "", seconds: 2, costUsd: null, generationId: null })),
    generateChat: vi.fn(),
    generateObject: generateObject as ConversationDeps["ai"]["generateObject"],
    generateSpeech: vi.fn(),
  };
  const deps: ConversationDeps = { ai, conversations: repos.conversations, mistakes: repos.mistakeRepo };
  const ctx: ConversationContext = {
    session: lesson(source),
    userId: 7,
    nativeLang: "ru",
    interfaceLang: "ru",
    config: DEFAULT_CONVERSATION_CONFIG,
    chatModel: "chat",
    reviewModel: "review",
    fallbackModel: null,
    remainingSec: null,
  };
  return { deps, ctx, repos, prompts };
}

function chunk(channel: LessonChunk["channel"], offsetMs: number, durationSec = 2.4): LessonChunk {
  return { channel, audio: new Uint8Array([1]), durationSec, offsetMs };
}

describe("takeLessonChunk", () => {
  // @business a lesson is transcribed while it goes on, and only the learner's lines are marked
  it("saves the teacher's phrase as the teacher's and checks only the learner's phrase for mistakes", async () => {
    const t = setup("tab", {
      heard: ["What did you do yesterday?", "Yesterday I go to the park."],
      issues: [{ fragment: "I go", correction: "I went" }],
    });
    const teacher = await takeLessonChunk(t.deps, t.ctx, chunk("teacher", 1000));
    const mine = await takeLessonChunk(t.deps, t.ctx, chunk("me", 4200));

    expect(teacher).toMatchObject({ role: "assistant", text: "What did you do yesterday?", mistakes: [] });
    expect(mine).toMatchObject({ role: "user", mistakes: [{ fragment: "I go", correction: "I went" }] });
    expect(t.repos.turns.map((turn) => [turn.role, turn.offsetMs, turn.durationMs])).toEqual([
      ["assistant", 1000, 2400],
      ["user", 4200, 2400],
    ]);
    expect(t.repos.mistakes).toHaveLength(1);
    expect(t.repos.mistakes[0]).toMatchObject({ sessionId: "l1", context: "Yesterday I go to the park." });
  });

  it("counts the seconds of a phrase nobody could make out, but saves no empty line", async () => {
    const t = setup("tab", { heard: [""] });
    expect(await takeLessonChunk(t.deps, t.ctx, chunk("me", 0, 1.2))).toBeNull();
    expect(t.repos.turns).toHaveLength(0);
    expect(t.repos.speech()).toBe(2);
  });

  it("answers a phrase sent again after a lost answer as already saved, without paying for it twice", async () => {
    const t = setup("tab", {
      heard: ["Yesterday I go home.", "something else"],
      issues: [{ fragment: "I go", correction: "I went" }],
    });
    const first = await takeLessonChunk(t.deps, t.ctx, chunk("me", 3000));
    const again = await takeLessonChunk(t.deps, t.ctx, chunk("me", 3000));

    expect(again).toEqual(first);
    expect(t.repos.turns).toHaveLength(1);
    expect(t.deps.ai.transcribe).toHaveBeenCalledTimes(1);
    expect(t.repos.speech()).toBe(3);
  });

  it("keeps the learner's phrase when the mistake check fails", async () => {
    const t = setup("tab", { heard: ["I am agree."] });
    vi.mocked(t.deps.ai.generateObject).mockRejectedValueOnce(new Error("timeout"));
    expect(await takeLessonChunk(t.deps, t.ctx, chunk("me", 0))).toMatchObject({ text: "I am agree.", mistakes: [] });
    expect(t.repos.turns).toHaveLength(1);
  });
});

describe("finishLesson", () => {
  it("writes the review from the lesson in the order it was said, as a lesson with a teacher", async () => {
    const t = setup("tab", { heard: ["Yes, I went to the cinema.", "Did you go anywhere at the weekend?"] });
    // The learner's answer came back from the transcriber before the teacher's question.
    await takeLessonChunk(t.deps, t.ctx, chunk("me", 5000));
    await takeLessonChunk(t.deps, t.ctx, chunk("teacher", 1000));
    const review = await finishLesson(t.deps, t.ctx);

    expect(review?.newWords[0]?.phrase).toBe("commute");
    expect(t.repos.finished()).toMatchObject({ status: "reviewed" });
    const prompt = t.prompts.at(-1) ?? "";
    expect(prompt).toContain("human teacher");
    expect(prompt.indexOf("Teacher: Did you go anywhere")).toBeLessThan(prompt.indexOf("Learner: Yes, I went"));
  });

  it("drops the teacher's words the learner's microphone picked up from the speakers, with their marks", async () => {
    const t = setup("tab", {
      heard: [
        "Tell me about your favourite film please",
        "tell me about your favourite film please",
        "My favourite film is Alien.",
      ],
      issues: [
        { fragment: "tell me about", correction: "tell me more about" },
        { fragment: "film is Alien", correction: "film is “Alien”" },
      ],
    });
    await takeLessonChunk(t.deps, t.ctx, chunk("teacher", 1000, 3));
    await takeLessonChunk(t.deps, t.ctx, chunk("me", 1100, 3));
    await takeLessonChunk(t.deps, t.ctx, chunk("me", 6000, 2));
    await finishLesson(t.deps, t.ctx);

    expect(t.repos.turns.map((turn) => turn.text)).toEqual([
      "Tell me about your favourite film please",
      "My favourite film is Alien.",
    ]);
    expect(t.repos.mistakes.map((m) => m.context)).toEqual(["My favourite film is Alien."]);
  });

  it("tells the two voices apart when one microphone heard the whole room", async () => {
    const t = setup("mic", {
      heard: ["How was your weekend?", "It was good, I go to my parents.", "You went to your parents."],
      issues: [{ fragment: "I go", correction: "I went" }],
      teacherLines: [1, 3, 99],
    });
    for (const [i, at] of [0, 3000, 6000].entries()) await takeLessonChunk(t.deps, t.ctx, chunk("room", at + i));
    await finishLesson(t.deps, t.ctx);

    expect(t.repos.turns.map((turn) => turn.role)).toEqual(["assistant", "user", "assistant"]);
    // The teacher's correction contained no "I go", but every line was checked: only the learner's marks stay.
    expect(t.repos.mistakes.map((m) => m.context)).toEqual(["It was good, I go to my parents."]);
    expect(t.prompts.at(-1)).toContain("Teacher: How was your weekend?");
  });

  it("still reviews a room recording when the voices could not be told apart", async () => {
    const t = setup("mic", { heard: ["How are you?", "I am fine."], teacherLines: new Error("timeout") });
    await takeLessonChunk(t.deps, t.ctx, chunk("room", 0));
    await takeLessonChunk(t.deps, t.ctx, chunk("room", 2000));
    expect(await finishLesson(t.deps, t.ctx)).not.toBeNull();
    expect(t.repos.finished()).toMatchObject({ status: "reviewed" });
  });

  it("closes a recording where the learner never spoke without a review", async () => {
    const t = setup("tab", { heard: ["Can you hear me?"] });
    await takeLessonChunk(t.deps, t.ctx, chunk("teacher", 0));
    expect(await finishLesson(t.deps, t.ctx)).toBeNull();
    expect(t.repos.finished()).toEqual({ status: "ended", review: null });
  });
});
