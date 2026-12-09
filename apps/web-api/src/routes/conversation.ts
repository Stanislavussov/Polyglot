import { PassThrough } from "node:stream";
import {
  answerLastTurn,
  type ConversationContext,
  type ConversationDeps,
  type ConversationEmit,
  type ConversationEvent,
  type ConversationSession,
  type ConversationSetup,
  errorFields,
  FEATURE_KEYS,
  finishConversation,
  isStaleSession,
  type LimitKind,
  logEvent,
  type MinutesDecision,
  type MinutesWindow,
  offerHelp,
  openConversation,
  resolveConversationSetup,
  takeLearnerTurn,
  type User,
  wavDurationSec,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { featureLocked, hasFeature, learnerSettings, limitBody } from "./learn-shared.js";
import { installWavParser } from "./voice.js";

const NDJSON = "application/x-ndjson";
const HISTORY_LIMIT = 30;

const startBody = z.object({
  topic: z.string().trim().max(120).nullable().optional(),
  voice: z.string().trim().max(40).optional(),
  lang: z.string().trim().max(8).optional(),
});
const idParams = z.object({ id: z.string().uuid() });
const turnQuery = z.object({
  merge: z.enum(["0", "1"]).optional(),
  final: z.enum(["0", "1"]).optional(),
});

/** What the browser reads: the voice as base64, since NDJSON lines are text. */
type WireEvent =
  | Exclude<ConversationEvent, { type: "say" }>
  | { type: "say"; turnId: number; text: string; audio: string | null }
  | { type: "session"; id: string; lang: string; topic: string | null; voice: string; remainingSec: number | null }
  | { type: "error"; code: string };

function toWire(event: ConversationEvent): WireEvent {
  if (event.type !== "say") return event;
  return { ...event, audio: event.audio ? Buffer.from(event.audio).toString("base64") : null };
}

/**
 * Opens an NDJSON reply and runs `work` against it. The HTTP status is always 200 once the
 * stream is open, so a failure becomes an `error` line the client shows as "try again".
 */
async function streamEvents(
  reply: FastifyReply,
  work: (emit: ConversationEmit, write: (line: WireEvent) => void) => Promise<void>,
  failure: { event: string; code: string },
): Promise<FastifyReply> {
  const stream = new PassThrough();
  const write = (line: WireEvent) => {
    if (!stream.writableEnded) stream.write(`${JSON.stringify(line)}\n`);
  };
  // nginx buffers proxied replies by default, which would hold the first sentence until the last.
  void reply
    .header("content-type", `${NDJSON}; charset=utf-8`)
    .header("cache-control", "no-store")
    .header("x-accel-buffering", "no")
    .send(stream);
  try {
    await work((event) => write(toWire(event)), write);
  } catch (err) {
    logEvent(failure.event, { channel: "web", ...errorFields(err) }, "error");
    write({ type: "error", code: failure.code });
  }
  stream.end();
  return reply;
}

function deps(services: WebServices): ConversationDeps {
  return {
    ai: services.ai,
    conversations: services.conversationRepository,
    mistakes: services.learningMistakeRepository,
  };
}

interface Loaded {
  setup: ConversationSetup;
  nativeLang: string;
  interfaceLang: string;
}

async function load(services: WebServices, user: User, at: Date): Promise<Loaded> {
  const [setup, { settings, lang }] = await Promise.all([
    resolveConversationSetup(services, user, at),
    learnerSettings(services, user),
  ]);
  return { setup, nativeLang: settings?.nativeLang ?? "en", interfaceLang: lang };
}

function contextFor(user: User, session: ConversationSession, loaded: Loaded): ConversationContext {
  const { setup } = loaded;
  const level = setup.levels[session.lang];
  return {
    session,
    userId: user.id,
    nativeLang: loaded.nativeLang,
    interfaceLang: loaded.interfaceLang,
    ...(level ? { level } : {}),
    config: setup.config,
    chatModel: setup.chatModel,
    reviewModel: setup.reviewModel,
    fallbackModel: setup.fallbackModel,
    // Ending a talk and its review are never refused for a spent pool, so a refusal reads as 0.
    remainingSec: setup.minutes.ok ? setup.minutes.remainingSec : 0,
  };
}

async function gate(services: WebServices, user: User, reply: FastifyReply): Promise<boolean> {
  if (await hasFeature(services, user, FEATURE_KEYS.liveConversation)) return true;
  await featureLocked(reply, FEATURE_KEYS.liveConversation);
  return false;
}

const TALK_LIMIT_KIND: Record<MinutesWindow, LimitKind> = {
  month: "talkMonth",
  once: "talkOnce",
  trial: "talkTrial",
};

function spentPoolBody(services: WebServices, user: User, minutes: Extract<MinutesDecision, { ok: false }>) {
  return limitBody(services, user, TALK_LIMIT_KIND[minutes.window], { reached: minutes.limitMin });
}

async function refuseSpentPool(
  services: WebServices,
  reply: FastifyReply,
  user: User,
  loaded: Loaded,
): Promise<boolean> {
  const minutes = loaded.setup.minutes;
  if (minutes.ok) return false;
  logEvent("limit.reached", { userId: user.id, reason: "conversation", window: minutes.window, channel: "web" });
  await reply
    .status(429)
    .send({ code: "talk_limit", limitMin: minutes.limitMin, ...(await spentPoolBody(services, user, minutes)) });
  return true;
}

/** Gate, ownership, a call still open, and minutes left — in that order; sends the refusal itself. */
async function liveContext(
  services: WebServices,
  user: User,
  reply: FastifyReply,
  sessionId: string,
  at: Date,
): Promise<ConversationContext | null> {
  if (!(await gate(services, user, reply))) return null;
  const session = await services.conversationRepository.getSession(sessionId, user.id);
  if (!session) {
    await reply.status(404).send({ code: "not_found" });
    return null;
  }
  if (session.status !== "live") {
    await reply.status(409).send({ code: "talk_ended" });
    return null;
  }
  const loaded = await load(services, user, at);
  if (await refuseSpentPool(services, reply, user, loaded)) return null;
  return contextFor(user, session, loaded);
}

async function sessionDetail(services: WebServices, session: ConversationSession) {
  const [turns, mistakes] = await Promise.all([
    services.conversationRepository.getTurns(session.id),
    services.learningMistakeRepository.listForSession(session.id, session.userId),
  ]);
  return {
    id: session.id,
    lang: session.lang,
    topic: session.topic,
    status: session.status,
    speechSec: session.speechSec,
    startedAt: session.startedAt.toISOString(),
    review: session.review,
    turns: turns.map((turn) => ({ id: turn.id, role: turn.role, text: turn.text })),
    mistakes: mistakes.map((m) => ({
      id: m.id,
      turnId: m.turnId,
      fragment: m.fragment,
      correction: m.correction,
      category: m.category,
      explanation: m.explanation,
      example: m.example,
    })),
  };
}

/** Writes the review; on a model failure the talk still ends, and a later open retries the review. */
async function finish(services: WebServices, ctx: ConversationContext): Promise<boolean> {
  try {
    await finishConversation(deps(services), ctx);
    logEvent("conversation.ended", { speechSec: ctx.session.speechSec, channel: "web" });
    return true;
  } catch (err) {
    logEvent("conversation.review_failed", { channel: "web", ...errorFields(err) }, "error");
    await services.conversationRepository.finish(ctx.session.id, { status: "ended", review: null });
    return false;
  }
}

/** Live voice conversation with the AI tutor (Task 90): role-gated while it is tested in production. */
export function conversationRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()) {
  installWavParser(app);

  app.post("/api/conversation", async (request, reply) => {
    const parsed = startBody.safeParse(request.body ?? {});
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply))) return reply;
    const loaded = await load(services, user, now());
    if (await refuseSpentPool(services, reply, user, loaded)) return reply;

    const { settings } = await learnerSettings(services, user);
    const learning = settings?.learningLangs ?? [];
    const lang = parsed.data.lang && learning.includes(parsed.data.lang) ? parsed.data.lang : learning[0];
    if (!lang) return reply.status(409).send({ code: "no_language" });
    const voices = loaded.setup.config.voices;
    const voice = parsed.data.voice && voices.includes(parsed.data.voice) ? parsed.data.voice : (voices[0] ?? "eve");

    const session = await services.conversationRepository.createSession({
      userId: user.id,
      lang,
      topic: parsed.data.topic || null,
      voice,
    });
    const ctx = contextFor(user, session, loaded);
    logEvent("conversation.started", { lang, withTopic: session.topic !== null, channel: "web" });
    return streamEvents(
      reply,
      async (emit, write) => {
        write({ type: "session", id: session.id, lang, topic: session.topic, voice, remainingSec: ctx.remainingSec });
        await openConversation(deps(services), ctx, emit);
      },
      { event: "conversation.open_failed", code: "talk_failed" },
    );
  });

  app.post("/api/conversation/:id/turn", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const query = turnQuery.safeParse(request.query);
    if (!params.success || !query.success) return reply.status(400).send({ code: "invalid_request" });
    const ctx = await liveContext(services, request.learner, reply, params.data.id, now());
    if (!ctx) return reply;

    const audio = request.body instanceof Uint8Array ? request.body : null;
    const durationSec = audio ? wavDurationSec(audio) : null;
    if (!audio || durationSec === null) return reply.status(400).send({ code: "invalid_audio" });
    if (durationSec > ctx.config.maxTurnSec) {
      return reply.status(422).send({ code: "voice_too_long", max: ctx.config.maxTurnSec });
    }
    return streamEvents(
      reply,
      (emit) =>
        takeLearnerTurn(
          deps(services),
          ctx,
          { audio, durationSec, merge: query.data.merge === "1", final: query.data.final === "1" },
          emit,
        ),
      { event: "conversation.turn_failed", code: "talk_failed" },
    );
  });

  app.post("/api/conversation/:id/reply", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const ctx = await liveContext(services, request.learner, reply, params.data.id, now());
    if (!ctx) return reply;
    return streamEvents(
      reply,
      async (emit, write) => {
        if (!(await answerLastTurn(deps(services), ctx, emit))) write({ type: "error", code: "nothing_to_answer" });
      },
      { event: "conversation.reply_failed", code: "talk_failed" },
    );
  });

  app.post("/api/conversation/:id/help", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const ctx = await liveContext(services, request.learner, reply, params.data.id, now());
    if (!ctx) return reply;
    return streamEvents(reply, (emit) => offerHelp(deps(services), ctx, emit), {
      event: "conversation.help_failed",
      code: "talk_failed",
    });
  });

  app.post("/api/conversation/:id/end", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply))) return reply;
    const session = await services.conversationRepository.getSession(params.data.id, user.id);
    if (!session) return reply.status(404).send({ code: "not_found" });
    if (session.status !== "reviewed") {
      const ctx = contextFor(user, session, await load(services, user, now()));
      if (!(await finish(services, ctx))) return reply.status(502).send({ code: "review_failed" });
    }
    const fresh = await services.conversationRepository.getSession(session.id, user.id);
    return sessionDetail(services, fresh ?? session);
  });

  app.get("/api/conversations", async (request, reply) => {
    const user = request.learner;
    if (!(await gate(services, user, reply))) return reply;
    const at = now();
    const [items, setup] = await Promise.all([
      services.conversationRepository.list(user.id, HISTORY_LIMIT),
      resolveConversationSetup(services, user, at),
    ]);
    const spent = setup.minutes.ok ? null : await spentPoolBody(services, user, setup.minutes);
    return {
      remainingSec: setup.minutes.ok ? setup.minutes.remainingSec : 0,
      limited: !setup.minutes.ok,
      limit: spent && { kind: spent.limitKind, offer: spent.offer, resetAt: spent.resetAt },
      voices: setup.config.voices,
      timing: {
        pauseMs: setup.config.pauseMs,
        helpAfterMs: setup.config.helpAfterMs,
        maxTurnSec: setup.config.maxTurnSec,
      },
      items: items.map((item) => ({
        id: item.id,
        lang: item.lang,
        topic: item.topic,
        // An abandoned call reads as over; opening it writes the review.
        status: isStaleSession(item, at) ? "ended" : item.status,
        speechSec: item.speechSec,
        startedAt: item.startedAt.toISOString(),
        turnCount: item.turnCount,
        mistakeCount: item.mistakeCount,
      })),
    };
  });

  app.get("/api/conversation/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await gate(services, user, reply))) return reply;
    let session = await services.conversationRepository.getSession(params.data.id, user.id);
    if (!session) return reply.status(404).send({ code: "not_found" });
    const at = now();
    // A call left open (tab closed) or whose review failed gets its review the first time it is opened.
    if (isStaleSession(session, at) || session.status === "ended") {
      await finish(services, contextFor(user, session, await load(services, user, at)));
      session = (await services.conversationRepository.getSession(session.id, user.id)) ?? session;
    }
    return sessionDetail(services, session);
  });
}
