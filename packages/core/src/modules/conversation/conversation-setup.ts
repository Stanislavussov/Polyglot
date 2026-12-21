import type { ServiceContainer } from "../../ports/container.js";
import type { ConversationConfig } from "../../ports/settings.port.js";
import { resolveMentorModels } from "../mentor/mentor-setup.js";
import { checkConversationMinutes, type MinutesDecision, type MinutesSubject, monthStartUtc } from "./minutes.js";

export interface ConversationSetup {
  config: ConversationConfig;
  chatModel: string;
  reviewModel: string;
  fallbackModel: string | null;
  /** CEFR level per language code. */
  levels: Record<string, string>;
  minutes: MinutesDecision;
}

/**
 * Everything a channel needs before a conversation turn, read once: the models (an empty
 * conversation model follows the mentor's, which already follows the plan default chain),
 * the learner's levels, and what is left of the month's minutes.
 */
export async function resolveConversationSetup(
  deps: Pick<ServiceContainer, "settings" | "userRepository" | "conversationRepository">,
  user: MinutesSubject & { id: number },
  now: Date,
): Promise<ConversationSetup> {
  const [config, mentor, usedSec] = await Promise.all([
    deps.settings.getConversationConfig(),
    resolveMentorModels(deps, user.id, user.subscriptionPlan),
    deps.conversationRepository.speechSecondsSince(user.id, monthStartUtc(now), "talk"),
  ]);
  const chatModel = config.chatModelId.trim() || mentor.model;
  return {
    config,
    chatModel,
    reviewModel: config.reviewModelId.trim() || chatModel,
    fallbackModel: mentor.fallbackModel,
    levels: mentor.levels,
    minutes: checkConversationMinutes(user, config, usedSec),
  };
}

/** A live session untouched this long was abandoned (tab closed, phone locked): it is over. */
export const STALE_SESSION_MS = 30 * 60 * 1000;

export function isStaleSession(session: { status: string; lastActivityAt: Date }, now: Date): boolean {
  return session.status === "live" && now.getTime() - session.lastActivityAt.getTime() > STALE_SESSION_MS;
}
