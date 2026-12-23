import {
  acceptsLessonChunks,
  type ConversationContext,
  type ConversationSession,
  channelFits,
  checkLessonAllowance,
  errorFields,
  FEATURE_KEYS,
  finishLesson,
  isStaleSession,
  LESSON_CHANNELS,
  LESSON_MAX_MIN,
  LESSON_SOURCES,
  type LessonAllowance,
  type LessonSource,
  logEvent,
  monthStartUtc,
  takeLessonChunk,
  type User,
  wavDurationSec,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { contextFor, deps, gate, type Loaded, load, sessionDetail } from "./conversation-shared.js";
import { learnerSettings } from "./learn-shared.js";
import { installWavParser } from "./voice.js";

const HISTORY_LIMIT = 30;

const startBody = z.object({
  lang: z.string().trim().max(8).optional(),
  source: z.enum(LESSON_SOURCES as [LessonSource, ...LessonSource[]]),
});
const idParams = z.object({ id: z.string().uuid() });
const chunkQuery = z.object({
  channel: z.enum(LESSON_CHANNELS),
  offsetMs: z.coerce
    .number()
    .int()
    .min(0)
    .max(LESSON_MAX_MIN * 60_000),
});

async function lessonSession(services: WebServices, id: string, userId: number): Promise<ConversationSession | null> {
  const session = await services.conversationRepository.getSession(id, userId);
  return session?.kind === "lesson" ? session : null;
}

async function allowance(services: WebServices, user: User, loaded: Loaded, at: Date): Promise<LessonAllowance> {
  const recorded = await services.conversationRepository.lessonsRecordedSince(user.id, monthStartUtc(at));
  return checkLessonAllowance(user, loaded.setup.config, recorded);
}

/** Writes the review; on a model failure the lesson still ends, and a later open retries it. */
async function finish(services: WebServices, ctx: ConversationContext): Promise<boolean> {
  try {
    await finishLesson(deps(services), ctx);
    logEvent("lesson.ended", { speechSec: ctx.session.speechSec, source: ctx.session.source, channel: "web" });
    return true;
  } catch (err) {
    logEvent("lesson.review_failed", { channel: "web", ...errorFields(err) }, "error");
    await services.conversationRepository.finish(ctx.session.id, { status: "ended", review: null });
    return false;
  }
}

async function reviewIfOver(services: WebServices, user: User, session: ConversationSession, at: Date) {
  if (!isStaleSession(session, at) && session.status !== "ended") return session;
  await finish(services, contextFor(user, session, await load(services, user, at)));
  return (await services.conversationRepository.getSession(session.id, user.id)) ?? session;
}

/**
 * A lesson with a human teacher, recorded in the browser (Task 92): each track's phrases arrive
 * one by one while the lesson goes on, and the review is written at the end. Same access and
 * monthly minutes as the conversation with the tutor.
 */
export function lessonRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()) {
  installWavParser(app);

  app.post("/api/lessons", async (request, reply) => {
    const parsed = startBody.safeParse(request.body ?? {});
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply, FEATURE_KEYS.liveConversation))) return reply;
    const at = now();
    const loaded = await load(services, user, at);
    const allowed = await allowance(services, user, loaded, at);
    if (!allowed.ok) {
      logEvent("limit.reached", { userId: user.id, reason: "lesson", channel: "web" });
      return reply.status(429).send({ code: "lesson_limit", limit: allowed.limit });
    }

    const { settings } = await learnerSettings(services, user);
    const learning = settings?.learningLangs ?? [];
    const lang = parsed.data.lang && learning.includes(parsed.data.lang) ? parsed.data.lang : learning[0];
    if (!lang) return reply.status(409).send({ code: "no_language" });

    const session = await services.conversationRepository.createSession({
      userId: user.id,
      kind: "lesson",
      source: parsed.data.source,
      lang,
      topic: null,
      tone: null,
      voice: "",
    });
    logEvent("lesson.started", { lang, source: parsed.data.source, channel: "web" });
    return { id: session.id, lang, source: session.source };
  });

  app.post("/api/lessons/:id/chunk", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const query = chunkQuery.safeParse(request.query);
    if (!params.success || !query.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply, FEATURE_KEYS.liveConversation))) return reply;
    const session = await lessonSession(services, params.data.id, user.id);
    if (!session) return reply.status(404).send({ code: "not_found" });
    const at = now();
    if (!acceptsLessonChunks(session, at)) return reply.status(409).send({ code: "lesson_ended" });
    if (!channelFits(session.source, query.data.channel)) return reply.status(400).send({ code: "invalid_channel" });

    const audio = request.body instanceof Uint8Array ? request.body : null;
    const durationSec = audio ? wavDurationSec(audio) : null;
    if (!audio || durationSec === null) return reply.status(400).send({ code: "invalid_audio" });
    const loaded = await load(services, user, at);
    if (durationSec > loaded.setup.config.maxTurnSec) {
      return reply.status(422).send({ code: "voice_too_long", max: loaded.setup.config.maxTurnSec });
    }
    // A started lesson is already counted against the month, and its length is capped above: no meter per phrase.
    try {
      const line = await takeLessonChunk(deps(services), contextFor(user, session, loaded), {
        channel: query.data.channel,
        audio,
        durationSec,
        offsetMs: query.data.offsetMs,
      });
      return { line };
    } catch (err) {
      // The browser keeps the phrase and sends it again; nothing was saved.
      logEvent("lesson.chunk_failed", { channel: "web", ...errorFields(err) }, "warn");
      return reply.status(502).send({ code: "transcribe_failed" });
    }
  });

  app.post("/api/lessons/:id/end", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply, FEATURE_KEYS.liveConversation))) return reply;
    const session = await lessonSession(services, params.data.id, user.id);
    if (!session) return reply.status(404).send({ code: "not_found" });
    if (session.status !== "reviewed") {
      const ctx = contextFor(user, session, await load(services, user, now()));
      if (!(await finish(services, ctx))) return reply.status(502).send({ code: "review_failed" });
    }
    const fresh = await services.conversationRepository.getSession(session.id, user.id);
    return sessionDetail(services, fresh ?? session);
  });

  app.get("/api/lessons", async (request, reply) => {
    const user = request.learner;
    if (!(await gate(services, user, reply, FEATURE_KEYS.liveConversation))) return reply;
    const at = now();
    const [items, loaded] = await Promise.all([
      services.conversationRepository.list(user.id, HISTORY_LIMIT, "lesson"),
      load(services, user, at),
    ]);
    const allowed = await allowance(services, user, loaded, at);
    return {
      // null = no monthly cap; 0 = none left, or none in this plan (`lessonLimit` 0).
      lessonsLeft: allowed.ok ? allowed.left : 0,
      lessonLimit: allowed.limit,
      maxLessonMin: LESSON_MAX_MIN,
      items: items.map((item) => ({
        id: item.id,
        lang: item.lang,
        // An abandoned recording reads as over; opening it writes the review.
        status: isStaleSession(item, at) ? "ended" : item.status,
        speechSec: item.speechSec,
        startedAt: item.startedAt.toISOString(),
        turnCount: item.turnCount,
        mistakeCount: item.mistakeCount,
      })),
    };
  });

  app.get("/api/lessons/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply, FEATURE_KEYS.liveConversation))) return reply;
    const session = await lessonSession(services, params.data.id, user.id);
    if (!session) return reply.status(404).send({ code: "not_found" });
    return sessionDetail(services, await reviewIfOver(services, user, session, now()));
  });
}
