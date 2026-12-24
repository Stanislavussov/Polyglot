/**
 * A lesson with a human teacher, recorded in the browser (Task 92), through the real routes
 * against Postgres:
 * - like the conversation, it is role-only: a learner on any plan is refused before the AI is called;
 * - two tracks: phrases arrive one by one, out of order, each transcribed as it comes; the
 *   learner's are checked for mistakes, a phrase sent twice is saved once;
 * - ending the lesson drops the teacher's voice the microphone picked up, writes the review once
 *   and lays the transcript out in the order it was said; the lesson then takes no more phrases;
 * - one microphone: the voices are told apart at the end, and only the learner's marks stay;
 * - lessons and talks keep to their own lists and their own pages, and a lesson counts against the
 *   month's lessons, never against the conversation minutes; an attempt that recorded nothing is no lesson.
 */
import { conversationRepository, userRepository } from "@polyglot/adapter-db";
import { type AIPort, monthStartUtc } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness, WEB_ORIGIN } from "./test-helpers/web-harness.js";

const BYTE_RATE = 32_000;

function wav(seconds: number): Buffer {
  const data = Math.round(seconds * BYTE_RATE);
  const buf = Buffer.alloc(44 + data);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + data, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16_000, 24);
  buf.writeUInt32LE(BYTE_RATE, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(data, 40);
  return buf;
}

/** A scripted transcriber and checker: each phrase is heard as the next line of `heard`. */
function scriptedAi(heard: string[], teacherLines: number[] = []) {
  const transcribe = vi.fn(async () => ({ text: heard.shift() ?? "", seconds: 2, costUsd: null, generationId: null }));
  const generateObject = vi.fn(async (prompt: string) => {
    if (prompt.includes("Decide for each report")) {
      return { verdicts: [{ number: 1, real: !prompt.includes("Do you not speak") }] };
    }
    if (prompt.includes("Find their real mistakes")) {
      return prompt.includes("goed")
        ? {
            errors: [
              {
                fragment: "goed",
                correction: "went",
                category: "tense",
                explanation: "Go is irregular: went.",
                example: "I went home.",
              },
            ],
          }
        : { errors: [] };
    }
    if (prompt.includes("Decide who said each line")) return { teacherLines };
    if (prompt.includes("Review a recorded")) {
      return {
        summary: "You answered every question. Practise irregular past forms.",
        naturalPhrases: [{ phrase: "I went to the park", meaning: "Я ходил в парк" }],
        newWords: [{ phrase: "swings", meaning: "качели" }],
      };
    }
    throw new Error(`unexpected prompt: ${prompt.slice(0, 80)}`);
  });
  return {
    transcribe,
    generateObject,
    generateChat: vi.fn(),
    generateSpeech: vi.fn(),
  } satisfies Partial<AIPort>;
}

async function setUp(audience: "admin" | "tester" | "product", heard: string[] = [], teacherLines: number[] = []) {
  const ai = scriptedAi(heard, teacherLines);
  const web = await createWebHarness({ ai });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, {
    learningLangs: ["en"],
    nativeLang: "ru",
    plan: "free",
  });
  if (audience !== "product") await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);

  const call = (method: "GET" | "POST", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
  const phrase = async (id: string, channel: string, offsetMs: number, seconds = 2.5) => {
    const res = await web.app.inject({
      method: "POST",
      url: `/api/lessons/${id}/chunk?channel=${channel}&offsetMs=${offsetMs}`,
      headers: { cookie, origin: WEB_ORIGIN, "content-type": "audio/wav" },
      payload: wav(seconds),
    });
    return { status: res.statusCode, body: res.json() as Record<string, unknown> };
  };
  return { ai, call, phrase, userId };
}

type Detail = {
  status: string;
  review: { summary: string } | null;
  turns: { id: number; role: string; text: string }[];
  mistakes: { turnId: number; fragment: string }[];
};

describe("web lesson recording", () => {
  it("is refused for a learner without the tester role, before any AI call", async () => {
    const { ai, call } = await setUp("product");

    expect(await call("POST", "/api/lessons", { source: "tab" })).toMatchObject({
      status: 403,
      body: { code: "feature_locked" },
    });
    expect((await call("GET", "/api/lessons")).status).toBe(403);
    expect(ai.transcribe).not.toHaveBeenCalled();
  });

  // @business the learner's lesson is transcribed while it goes on and reviewed at the end
  it("records both tracks, drops the teacher's voice picked up by the microphone, and reviews the lesson", async () => {
    // The admin, because only the admin can also open the talks the lesson must stay out of.
    const { ai, call, phrase } = await setUp("admin", [
      "Yesterday I goed to the park.",
      "What did you do yesterday?",
      "what did you do yesterday",
    ]);
    const started = await call("POST", "/api/lessons", { source: "tab" });
    expect(started).toMatchObject({ status: 200, body: { lang: "en", source: "tab" } });
    const { id } = started.body as { id: string };

    // The learner's answer comes back from the transcriber before the teacher's question.
    const answer = await phrase(id, "me", 4000);
    expect(answer).toMatchObject({
      status: 200,
      body: { line: { role: "user", text: "Yesterday I goed to the park.", mistakes: [{ fragment: "goed" }] } },
    });
    expect(await phrase(id, "teacher", 1000)).toMatchObject({ body: { line: { role: "assistant" } } });
    // Played through the speakers, the question reached the learner's microphone too.
    expect(await phrase(id, "me", 1200)).toMatchObject({ body: { line: { text: "what did you do yesterday" } } });
    // The answer to the first phrase was lost on the way; the browser sends it again.
    expect(await phrase(id, "me", 4000)).toEqual(answer);
    expect(ai.transcribe).toHaveBeenCalledTimes(3);

    const ended = await call("POST", `/api/lessons/${id}/end`);
    expect(ended.status).toBe(200);
    const detail = ended.body as Detail;
    expect(detail.status).toBe("reviewed");
    expect(detail.review?.summary).toContain("irregular");
    expect(detail.turns.map((turn) => [turn.role, turn.text])).toEqual([
      ["assistant", "What did you do yesterday?"],
      ["user", "Yesterday I goed to the park."],
    ]);
    expect(detail.mistakes.map((m) => m.fragment)).toEqual(["goed"]);

    // The review is written once; the lesson is over.
    expect((await call("POST", `/api/lessons/${id}/end`)).body).toMatchObject({ status: "reviewed" });
    const reviews = ai.generateObject.mock.calls.filter(([prompt]) => String(prompt).includes("Review a recorded"));
    expect(reviews).toHaveLength(1);
    expect(await phrase(id, "me", 9000)).toMatchObject({ status: 409, body: { code: "lesson_ended" } });

    const lessons = await call("GET", "/api/lessons");
    // The admin records without a monthly cap.
    expect(lessons.body).toMatchObject({
      lessonsLeft: null,
      lessonLimit: null,
      maxLessonMin: 60,
      items: [{ id, status: "reviewed", mistakeCount: 1 }],
    });
    expect(((await call("GET", "/api/conversations")).body as { items: unknown[] }).items).toEqual([]);
    expect((await call("GET", `/api/conversation/${id}`)).status).toBe(404);
    expect((await call("GET", `/api/lessons/${id}`)).body).toMatchObject({ status: "reviewed" });
  });

  it("tells the teacher from the learner when one microphone heard the whole room", async () => {
    const { call, phrase } = await setUp(
      "tester",
      ["What did you do yesterday?", "I goed to the park.", "You went to the park, good."],
      [1, 3],
    );
    const { id } = (await call("POST", "/api/lessons", { source: "mic" })).body as { id: string };

    expect(await phrase(id, "teacher", 0)).toMatchObject({ status: 400, body: { code: "invalid_channel" } });
    await phrase(id, "room", 0);
    await phrase(id, "room", 3000);
    await phrase(id, "room", 6000);
    const detail = (await call("POST", `/api/lessons/${id}/end`)).body as Detail;

    expect(detail.turns.map((turn) => turn.role)).toEqual(["assistant", "user", "assistant"]);
    expect(detail.mistakes).toHaveLength(1);
    expect(detail.turns.find((turn) => turn.id === detail.mistakes[0]?.turnId)?.text).toBe("I goed to the park.");
  });

  it("counts a lesson against the month's lessons and never against the conversation minutes", async () => {
    const { call, phrase, userId } = await setUp("tester", ["What did you do yesterday?"]);
    const since = monthStartUtc(new Date());
    // Sharing was set up, then the learner gave up before anyone spoke.
    await call("POST", "/api/lessons", { source: "tab" });
    const { id } = (await call("POST", "/api/lessons", { source: "tab" })).body as { id: string };
    await phrase(id, "teacher", 0, 20);

    expect(await conversationRepository.lessonsRecordedSince(userId, since)).toBe(1);
    expect(await conversationRepository.speechSecondsSince(userId, since, "lesson")).toBe(20);
    expect(await conversationRepository.speechSecondsSince(userId, since, "talk")).toBe(0);
  });

  it("closes a lesson where the learner never spoke without a review", async () => {
    const { call, phrase } = await setUp("tester", ["Can you hear me?"]);
    const { id } = (await call("POST", "/api/lessons", { source: "screen" })).body as { id: string };
    await phrase(id, "teacher", 0);

    expect((await call("POST", `/api/lessons/${id}/end`)).body).toMatchObject({ status: "ended", review: null });
  });
});
