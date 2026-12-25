/**
 * Live conversation on the web (Task 90), through the real routes against Postgres:
 * - the feature is role-only: a learner on any plan is refused before the AI is called, and
 *   `/api/me` hides the entry point;
 * - the admin starts a call: the tutor's opening is streamed as text + voice and stored;
 * - a finished turn streams heard → mistakes → voice, and the mistake is stored against the turn;
 * - an unfinished turn waits without calling the tutor, and the continuation merges into it,
 *   shown at once as heard, then again with a mis-heard word repaired, and stored repaired;
 * - the learner picks the tutor's tone and voice: the tone reaches the tutor on every turn, the
 *   voice speaks the call, and each voice can be heard first from a sample recorded once;
 * - ending the call writes the review once; the talk then refuses more turns;
 * - "My mistakes" lists the call's mistake, which resolves after three right answers in a row;
 * - a grammar check's mistakes land in the same list.
 */
import { conversationRepository, learningMistakeRepository, userRepository } from "@polyglot/adapter-db";
import { type AIPort, CONVERSATION_SCENES, CONVERSATION_TONES, VOICE_SAMPLE_TEXT } from "@polyglot/core";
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

type Line = Record<string, unknown> & { type: string };

/** A scripted tutor: each prompt kind gets its canned answer, so every line of the stream is predictable. */
function scriptedAi(heard: string[]) {
  const transcribe = vi.fn(async () => ({ text: heard.shift() ?? "", seconds: 2, costUsd: null, generationId: null }));
  const generateChat = vi.fn(async () => "Oh, you went to the park! What did you see?");
  const generateSpeech = vi.fn(async () => ({ bytes: new Uint8Array([1, 2, 3]), generationId: null }));
  const generateObject = vi.fn(async (prompt: string) => {
    if (prompt.includes("speech recogniser")) {
      const heardText = prompt.split('"""').at(-2) ?? "";
      return { fixes: heardText.includes("grin") ? [{ heard: "grin", meant: "green", kind: "misheard" }] : [] };
    }
    if (prompt.includes("has just paused")) return { complete: true, reason: "complete" };
    if (prompt.includes("Decide for each report")) {
      return { verdicts: [{ number: 1, real: !prompt.includes("Do you not speak") }] };
    }
    if (prompt.includes("Find their real mistakes")) {
      if (prompt.includes("Don't you speak Czech?")) {
        return {
          errors: [
            {
              fragment: "Don't you speak",
              correction: "Do you not speak",
              category: "grammar",
              explanation: "A question takes no negation.",
              example: "Do you speak Czech?",
            },
          ],
        };
      }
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
    if (prompt.includes("Review a spoken")) {
      return {
        summary: "You told a clear story. Practise irregular past forms.",
        naturalPhrases: [{ phrase: "I went to the park", meaning: "Я ходил в парк" }],
        newWords: [{ phrase: "park", meaning: "парк" }],
      };
    }
    // The written grammar check.
    return {
      detectedLanguage: "en",
      errors: [
        {
          fragment: "she go",
          correction: "she goes",
          category: "agreement",
          explanation: "Third person takes -s.",
          example: "He goes.",
        },
      ],
      correctedText: "Every day she goes to work.",
      naturalAlternative: null,
    };
  });
  return { transcribe, generateChat, generateSpeech, generateObject } satisfies Partial<AIPort>;
}

async function setUp(audience: "admin" | "tester" | "product", heard: string[] = [], learningLangs = ["en"]) {
  const ai = scriptedAi(heard);
  const web = await createWebHarness({ ai });
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, {
    learningLangs,
    nativeLang: "ru",
    plan: "free",
  });
  if (audience !== "product") await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const signal = vi.fn();
  Object.assign(web.bot.services, { botSignals: { send: signal } });

  const stream = async (url: string, payload?: Buffer | Record<string, unknown>) => {
    const audio = Buffer.isBuffer(payload);
    const res = await web.app.inject({
      method: "POST",
      url,
      headers: {
        cookie,
        origin: WEB_ORIGIN,
        "content-type": audio ? "audio/wav" : "application/json",
      },
      payload: audio ? payload : JSON.stringify(payload ?? {}),
    });
    const lines =
      res.statusCode === 200
        ? res.body
            .split("\n")
            .filter(Boolean)
            .map((line) => JSON.parse(line) as Line)
        : [];
    return { status: res.statusCode, lines, body: res.statusCode === 200 ? null : res.json() };
  };
  const call = (method: "GET" | "POST", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
  const sample = (voice: string, lang: string) =>
    web.app.inject({
      method: "GET",
      url: `/api/conversation/voices/${voice}/sample?lang=${lang}`,
      headers: { cookie, origin: WEB_ORIGIN },
    });
  return { ai, userId, stream, call, sample, signal };
}

describe("web live conversation", () => {
  it("is invisible and refused for a regular learner, before any AI call", async () => {
    const { ai, stream, call } = await setUp("product");

    expect((await call("GET", "/api/me")).body).toMatchObject({
      access: { talk: "off", lesson: "off", mistakes: "off" },
    });
    expect(await stream("/api/conversation")).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect((await call("GET", "/api/mistakes")).status).toBe(403);
    expect(ai.generateChat).not.toHaveBeenCalled();
  });

  it("is hidden from a tester, who keeps their mistakes", async () => {
    const { ai, stream, call } = await setUp("tester");

    expect((await call("GET", "/api/me")).body).toMatchObject({
      access: { lesson: "ok", mistakes: "ok", talk: "off" },
    });
    expect(await stream("/api/conversation")).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect((await call("GET", "/api/conversations")).status).toBe(403);
    expect((await call("GET", "/api/mistakes")).status).toBe(200);
    expect(ai.generateChat).not.toHaveBeenCalled();
  });

  it("talks in the learning language the learner picked, and in their first one when the pick is not theirs", async () => {
    const { userId, stream } = await setUp("admin", [], ["en", "de"]);

    const picked = await stream("/api/conversation", { lang: "de" });
    expect(picked.lines[0]).toMatchObject({ type: "session", lang: "de" });
    const pickedId = String(picked.lines[0]!.id);
    expect((await conversationRepository.getSession(pickedId, userId))?.lang).toBe("de");

    const unknown = await stream("/api/conversation", { lang: "fr" });
    expect(unknown.lines[0]).toMatchObject({ type: "session", lang: "en" });
  });

  it("plays the everyday situation the learner picked, and names it in the history", async () => {
    const { ai, userId, stream, call } = await setUp("admin");

    const opened = await stream("/api/conversation", { topic: "interview" });
    const sessionId = String(opened.lines[0]!.id);
    expect(JSON.stringify(ai.generateChat.mock.calls[0])).toContain(CONVERSATION_SCENES.interview);
    expect((await conversationRepository.getSession(sessionId, userId))?.topic).toBe("interview");

    const history = (await call("GET", "/api/conversations")).body as { scenes: string[]; items: { topic: string }[] };
    expect(history.scenes).toContain("interview");
    expect(history.items[0]?.topic).toBe("interview");
  });

  it("speaks in the tone and the voice the learner picked, takes a tone in their own words, and defaults the rest", async () => {
    const { ai, userId, stream, call } = await setUp("admin", ["I am fine."]);
    const history = (await call("GET", "/api/conversations")).body as { voices: string[]; tones: string[] };
    expect(history.tones).toEqual(Object.keys(CONVERSATION_TONES));
    const voice = history.voices[1]!;

    const opened = await stream("/api/conversation", { tone: "street", voice });
    const sessionId = String(opened.lines[0]!.id);
    expect(opened.lines[0]).toMatchObject({ type: "session", voice });
    expect(await conversationRepository.getSession(sessionId, userId)).toMatchObject({ tone: "street", voice });
    expect(JSON.stringify(ai.generateChat.mock.calls[0])).toContain(CONVERSATION_TONES.street);
    expect(ai.generateSpeech.mock.calls[0]![0]).toMatchObject({ voice });

    await stream(`/api/conversation/${sessionId}/turn?final=1`, wav(2));
    expect(JSON.stringify(ai.generateChat.mock.calls.at(-1))).toContain(CONVERSATION_TONES.street);

    const own = await stream("/api/conversation", { tone: "  like a pirate captain ", voice: "nobody" });
    const ownSession = await conversationRepository.getSession(String(own.lines[0]!.id), userId);
    expect(ownSession).toMatchObject({ tone: "like a pirate captain", voice: history.voices[0] });
    expect(JSON.stringify(ai.generateChat.mock.calls.at(-1))).toContain("like a pirate captain");

    const plain = await stream("/api/conversation", { tone: " " });
    expect(await conversationRepository.getSession(String(plain.lines[0]!.id), userId)).toMatchObject({ tone: null });
  });

  it("plays a sample of each voice, recorded once, and refuses a voice that is not offered", async () => {
    const { ai, sample, call } = await setUp("admin");
    const { voices } = (await call("GET", "/api/conversations")).body as { voices: string[] };
    const voice = voices[1]!;

    const first = await sample(voice, "en");
    expect(first.statusCode).toBe(200);
    expect(first.headers["content-type"]).toBe("audio/mpeg");
    expect([...first.rawPayload]).toEqual([1, 2, 3]);
    expect(ai.generateSpeech.mock.calls.at(-1)![0]).toMatchObject({ voice, text: VOICE_SAMPLE_TEXT.en });

    const spoken = ai.generateSpeech.mock.calls.length;
    expect((await sample(voice, "en")).statusCode).toBe(200);
    expect(ai.generateSpeech.mock.calls.length).toBe(spoken);

    expect((await sample("nobody", "en")).statusCode).toBe(404);
    expect(ai.generateSpeech.mock.calls.length).toBe(spoken);
  });

  it("says so when a voice cannot be recorded, and hides the samples from a learner without the feature", async () => {
    const admin = await setUp("admin");
    admin.ai.generateSpeech.mockRejectedValueOnce(new Error("400 unknown voice"));
    const { voices } = (await admin.call("GET", "/api/conversations")).body as { voices: string[] };
    const failed = await admin.sample(voices[2]!, "en");
    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toEqual({ code: "voice_unavailable" });

    const product = await setUp("product");
    expect((await product.sample(voices[0]!, "en")).statusCode).toBe(403);
    expect(product.ai.generateSpeech).not.toHaveBeenCalled();
  });

  it("runs a call end to end: opening, a corrected turn, a wait and its continuation, the review", async () => {
    const { ai, userId, stream, call, signal } = await setUp("admin", [
      "Yesterday I goed to the park",
      "I liked it because",
      "the trees were grin",
    ]);
    expect((await call("GET", "/api/me")).body).toMatchObject({
      access: { lesson: "ok", mistakes: "ok", talk: "ok" },
    });

    const opened = await stream("/api/conversation");
    expect(opened.status).toBe(200);
    expect(opened.lines.map((line) => line.type)).toEqual(["session", "say", "say", "done"]);
    const sessionId = String(opened.lines[0]!.id);
    expect(opened.lines[1]).toMatchObject({ text: "Oh, you went to the park!", audio: "AQID" });

    const turn = await stream(`/api/conversation/${sessionId}/turn`, wav(3));
    const types = turn.lines.map((line) => line.type);
    expect(types[0]).toBe("heard");
    expect(types).toContain("mistakes");
    expect(types.indexOf("mistakes")).toBeLessThan(types.indexOf("say"));
    expect(turn.lines.find((line) => line.type === "mistakes")).toMatchObject({
      items: [{ fragment: "goed", correction: "went", category: "tense" }],
    });
    expect(ai.transcribe.mock.calls[0]![0]).toMatchObject({ format: "wav", language: "en", userId });

    const chatsBeforeWait = ai.generateChat.mock.calls.length;
    const paused = await stream(`/api/conversation/${sessionId}/turn`, wav(2));
    expect(paused.lines.map((line) => line.type)).toEqual(["heard", "wait"]);
    expect(ai.generateChat.mock.calls.length).toBe(chatsBeforeWait);

    const continued = await stream(`/api/conversation/${sessionId}/turn?merge=1`, wav(2));
    expect(continued.lines.filter((line) => line.type === "heard")).toEqual([
      { type: "heard", turnId: paused.lines[0]!.turnId, text: "I liked it because the trees were grin" },
      { type: "heard", turnId: paused.lines[0]!.turnId, text: "I liked it because the trees were green" },
    ]);

    const turns = await conversationRepository.getTurns(sessionId);
    expect(turns.map((t) => t.role)).toEqual(["assistant", "user", "assistant", "user", "assistant"]);
    const session = await conversationRepository.getSession(sessionId, userId);
    expect(session?.speechSec).toBeGreaterThan(7);

    const ended = await call("POST", `/api/conversation/${sessionId}/end`);
    expect(ended).toMatchObject({
      status: 200,
      body: {
        status: "reviewed",
        review: { summary: expect.stringContaining("irregular") },
        mistakes: [{ fragment: "goed" }],
      },
    });
    expect(signal).toHaveBeenCalledExactlyOnceWith("talk-review");
    const reviewCalls = ai.generateObject.mock.calls.filter(([prompt]) => prompt.includes("Review a spoken")).length;
    await call("POST", `/api/conversation/${sessionId}/end`);
    expect(ai.generateObject.mock.calls.filter(([prompt]) => prompt.includes("Review a spoken")).length).toBe(
      reviewCalls,
    );
    expect(await stream(`/api/conversation/${sessionId}/turn`, wav(1))).toMatchObject({
      status: 409,
      body: { code: "talk_ended" },
    });

    const history = await call("GET", "/api/conversations");
    expect(history.body).toMatchObject({ remainingSec: null, items: [{ id: sessionId, mistakeCount: 1 }] });
  });

  it("keeps a correct phrase the quick check accused out of the call and out of My mistakes", async () => {
    const { stream, call } = await setUp("admin", ["Don't you speak Czech?"]);
    const opened = await stream("/api/conversation");
    const turn = await stream(`/api/conversation/${String(opened.lines[0]!.id)}/turn`, wav(1));

    expect(turn.lines.find((line) => line.type === "mistakes")).toMatchObject({ items: [] });
    expect((await call("GET", "/api/mistakes")).body).toMatchObject({ items: [] });
  });

  it("ignores the tutor's own voice heard over the reply, and takes real words said over it as a turn", async () => {
    const { userId, stream } = await setUp("admin", ["you went to the park", "Wait, I have a question"]);
    const opened = await stream("/api/conversation");
    const sessionId = String(opened.lines[0]!.id);

    const echo = await stream(`/api/conversation/${sessionId}/turn?over=1`, wav(1));
    expect(echo.lines).toEqual([{ type: "wait", reason: "silence" }]);
    expect((await conversationRepository.getTurns(sessionId)).map((t) => t.role)).toEqual(["assistant"]);

    const cutIn = await stream(`/api/conversation/${sessionId}/turn?over=1`, wav(1));
    expect(cutIn.lines.some((line) => line.type === "say")).toBe(true);
    const turns = await conversationRepository.getTurns(sessionId);
    expect(turns.map((t) => t.role)).toEqual(["assistant", "user", "assistant"]);
    // The line the learner cut into stays whole: they can still read it.
    expect(turns[0]?.text).toBe("Oh, you went to the park! What did you see?");

    // Going on over the new answer drops it, and its minutes are given back.
    const before = (await conversationRepository.getSession(sessionId, userId))!.speechSec;
    const merged = await stream(`/api/conversation/${sessionId}/turn?merge=1`, wav(1));
    expect(merged.lines.some((line) => line.type === "say")).toBe(true);
    expect((await conversationRepository.getSession(sessionId, userId))!.speechSec).toBe(before + 1);
  });

  it("keeps mistakes from a call and a grammar check together, until fixed three times in a row", async () => {
    const { stream, call, userId } = await setUp("admin", ["Yesterday I goed to the park"]);
    const opened = await stream("/api/conversation");
    await stream(`/api/conversation/${String(opened.lines[0]!.id)}/turn?final=1`, wav(2));
    expect((await call("POST", "/api/grammar-check", { text: "Every day she go to work." })).status).toBe(200);

    const dashboard = await call("GET", "/api/mistakes");
    expect(dashboard.body).toMatchObject({ totals: { open: 2, resolved: 0 }, dueCount: 2 });
    const sources = (
      await learningMistakeRepository.list(userId, { source: null, resolved: false, limit: 10, offset: 0 })
    )
      .map((m) => m.source)
      .sort();
    expect(sources).toEqual(["conversation", "grammar_check"]);

    const due = (await call("GET", "/api/mistakes/due")).body as { items: { id: number; fragment: string }[] };
    const spoken = due.items.find((item) => item.fragment === "goed")!;
    expect(await call("POST", `/api/mistakes/${spoken.id}/answer`, { knew: true })).toMatchObject({
      body: { resolved: false, streak: 1 },
    });
    await call("POST", `/api/mistakes/${spoken.id}/answer`, { knew: false });
    await call("POST", `/api/mistakes/${spoken.id}/answer`, { knew: true });
    await call("POST", `/api/mistakes/${spoken.id}/answer`, { knew: true });
    expect(await call("POST", `/api/mistakes/${spoken.id}/answer`, { knew: true })).toMatchObject({
      body: { resolved: true, streak: 3 },
    });
    expect((await call("GET", "/api/mistakes")).body).toMatchObject({ totals: { open: 1, resolved: 1 } });
  });
});
