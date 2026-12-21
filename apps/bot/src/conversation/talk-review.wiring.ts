/**
 * Post-call review in Telegram (Task 90).
 *
 * Calls happen on the web, but a learner who also uses the bot should find "how it went" in the
 * chat they open every day, with a button straight into mistake practice. The web writes the
 * review and signals the bot, and this sweep claims the reviews nobody has sent and sends each once.
 * It also runs whenever the scheduler wakes the database, which catches a lost signal. A timer of
 * its own once swept every minute and kept Neon awake around the clock (2026-12-09).
 *
 * A review is claimed before it is sent, so a failed send is not retried: the review is still on
 * the web, and a second copy after a Telegram hiccup would be worse than none.
 */

import {
  defaultFeatureAccess,
  errorFields,
  FEATURE_KEYS,
  isSupported,
  logEvent,
  newTraceId,
  runWithTrace,
  type ServiceContainer,
  t,
  topMistakes,
} from "@polyglot/core";
import { type Api, InlineKeyboard, type RawApi } from "grammy";
import { MISTAKES_PRACTICE_CALLBACK, renderTalkReview } from "../renderers/mistake.renderer.js";
import { isPermanentDeliveryFailure } from "../utils/telegram-errors.js";

const BATCH = 20;
// Older reviews are stale news; this also keeps the first sweep after a deploy from replaying history.
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

export type TalkReviewServices = Pick<
  ServiceContainer,
  "conversationRepository" | "learningMistakeRepository" | "userRepository" | "featureAccess"
>;

export type TalkReviewApi = Pick<Api<RawApi>, "sendMessage">;

export interface TalkReviewDeps {
  services: TalkReviewServices;
  api: TalkReviewApi;
  /** `https://…` without a trailing slash; undefined leaves out the "Open the review" button. */
  webAppOrigin?: string;
  now: Date;
}

async function deliverOne(
  deps: TalkReviewDeps,
  session: { id: string; userId: number; review: { summary: string } | null },
) {
  const { services } = deps;
  if (!session.review) return "skipped";
  const [user, telegramId, settings] = await Promise.all([
    services.userRepository.findById(session.userId),
    services.userRepository.getTelegramIdById(session.userId),
    services.userRepository.getSettings(session.userId),
  ]);
  // Signed up on the web and never linked Telegram: the review page is all they need.
  if (!user || telegramId === null) return "skipped";
  const access = services.featureAccess ?? defaultFeatureAccess;
  if (!(await access.checkFeatureAccess(user, FEATURE_KEYS.liveConversation)).hasAccess) return "skipped";

  const lang = settings && isSupported(settings.interfaceLang) ? settings.interfaceLang : "en";
  const mistakes = topMistakes(await services.learningMistakeRepository.listForSession(session.id, session.userId));
  const keyboard = new InlineKeyboard();
  if (mistakes.length > 0) keyboard.text(t("talkReviewPractice", lang), MISTAKES_PRACTICE_CALLBACK).row();
  if (deps.webAppOrigin)
    keyboard.url(t("talkReviewOpen", lang), `${deps.webAppOrigin}/learn/talk/?session=${session.id}`);

  try {
    await deps.api.sendMessage(telegramId, renderTalkReview(session.review, mistakes, lang), {
      parse_mode: "HTML",
      reply_markup: keyboard,
    });
    return "sent";
  } catch (err) {
    if (isPermanentDeliveryFailure(err)) return "blocked";
    throw err;
  }
}

/** One sweep: claims the unsent reviews and sends each. Never throws. */
export async function deliverTalkReviews(
  deps: TalkReviewDeps,
): Promise<{ sent: number; skipped: number; failed: number }> {
  const counts = { sent: 0, skipped: 0, failed: 0 };
  let sessions: Awaited<ReturnType<TalkReviewServices["conversationRepository"]["claimUnsentReviews"]>>;
  try {
    sessions = await deps.services.conversationRepository.claimUnsentReviews({
      endedAfter: new Date(deps.now.getTime() - MAX_AGE_MS),
      limit: BATCH,
    });
  } catch (err) {
    logEvent("talk_review.claim_failed", errorFields(err), "error");
    return counts;
  }
  for (const session of sessions) {
    try {
      const outcome = await deliverOne(deps, session);
      if (outcome === "sent") counts.sent++;
      else counts.skipped++;
    } catch (err) {
      counts.failed++;
      logEvent("talk_review.send_failed", { sessionId: session.id, ...errorFields(err) }, "error");
    }
  }
  if (sessions.length > 0) logEvent("talk_review.sweep_finished", counts);
  return counts;
}

/** The sweep bound to this bot, for the web's signal and the scheduler to run. */
export function createTalkReviewDelivery(
  api: TalkReviewApi,
  services: TalkReviewServices,
  webAppOrigin: string | undefined,
): () => Promise<void> {
  return () =>
    runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "talk_review_delivery" }, async () => {
      await deliverTalkReviews({ services, api, webAppOrigin, now: new Date() });
    });
}
