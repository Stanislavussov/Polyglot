import {
  type ConversationContext,
  type ConversationDeps,
  type ConversationSession,
  type ConversationSetup,
  FEATURE_KEYS,
  lessonOrder,
  logEvent,
  resolveConversationSetup,
  type User,
} from "@polyglot/core";
import type { FastifyReply } from "fastify";
import type { WebServices } from "../services.js";
import { featureLocked, hasFeature, learnerSettings } from "./learn-shared.js";

/** What a talk with the tutor and a recorded lesson both stand on. */
export function deps(services: WebServices): ConversationDeps {
  return {
    ai: services.ai,
    conversations: services.conversationRepository,
    mistakes: services.learningMistakeRepository,
  };
}

export interface Loaded {
  setup: ConversationSetup;
  nativeLang: string;
  interfaceLang: string;
}

export async function load(services: WebServices, user: User, at: Date): Promise<Loaded> {
  const [setup, { settings, lang }] = await Promise.all([
    resolveConversationSetup(services, user, at),
    learnerSettings(services, user),
  ]);
  return { setup, nativeLang: settings?.nativeLang ?? "en", interfaceLang: lang };
}

export function contextFor(user: User, session: ConversationSession, loaded: Loaded): ConversationContext {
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

export async function gate(services: WebServices, user: User, reply: FastifyReply): Promise<boolean> {
  if (await hasFeature(services, user, FEATURE_KEYS.liveConversation)) return true;
  await featureLocked(reply, FEATURE_KEYS.liveConversation);
  return false;
}

export async function refuseSpentPool(
  reply: FastifyReply,
  user: User,
  loaded: Loaded,
  reason: "conversation" | "lesson" = "conversation",
): Promise<boolean> {
  if (loaded.setup.minutes.ok) return false;
  logEvent("limit.reached", { userId: user.id, reason, channel: "web" });
  await reply.status(429).send({ code: "talk_limit", limitMin: loaded.setup.minutes.limitMin });
  return true;
}

export async function sessionDetail(services: WebServices, session: ConversationSession) {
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
    turns: (session.kind === "lesson" ? lessonOrder(turns) : turns).map((turn) => ({
      id: turn.id,
      role: turn.role,
      text: turn.text,
    })),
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
