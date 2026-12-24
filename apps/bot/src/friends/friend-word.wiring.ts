/**
 * "A friend sent you a word" in Telegram, for a learner who did not have the site open. The web signals once a word has
 * waited a while (`friend-reminder.ts` there); the scheduler runs the same sweep whenever the database is awake, which
 * catches a lost signal and brings what waited out the night.
 *
 * Words are claimed before the message is sent, so a failed send is not retried: they are still on the site, and a
 * second message after a Telegram hiccup would be worse than none.
 */
import { learnerProfileRepository, notificationDeliveryRepository, sharedWordRepository } from "@polyglot/adapter-db";
import {
  errorFields,
  isNight,
  isSupported,
  logEvent,
  newTraceId,
  runWithTrace,
  type ServiceContainer,
  TELL_AFTER_MS,
  TELL_MAX_AGE_MS,
  TELL_QUIET_MS,
  t,
  type WordPair,
} from "@polyglot/core";
import { type Api, InlineKeyboard, type RawApi } from "grammy";
import { logDelivery } from "../notifications/delivery-log.js";
import { renderFriendWords } from "../renderers/friend-word.renderer.js";
import { isPermanentDeliveryFailure } from "../utils/telegram-errors.js";

export interface FriendWordDeps {
  services: Pick<ServiceContainer, "userRepository">;
  api: Pick<Api<RawApi>, "sendMessage">;
  /** `https://…` without a trailing slash. */
  webAppOrigin: string;
  now: Date;
  /** Shorter waits, for tests. */
  ages?: { minAgeMs: number; quietMs: number };
}

type Outcome = "sent" | "skipped" | "later";

async function tellOne(deps: FriendWordDeps, { senderId, receiverId }: WordPair): Promise<Outcome> {
  const { userRepository } = deps.services;
  const [telegramId, settings, sender] = await Promise.all([
    userRepository.getTelegramIdById(receiverId),
    userRepository.getSettings(receiverId),
    learnerProfileRepository.get(senderId),
  ]);
  if (telegramId !== null && isNight(deps.now, settings?.timezone)) return "later";
  const words = await sharedWordRepository.markTold(receiverId, senderId);
  const first = words[0];
  // Opened meanwhile; signed up on the web without Telegram; or asked for no messages.
  if (!first || telegramId === null || settings?.notificationEnabled === false || !sender) return "skipped";

  const lang = settings && isSupported(settings.interfaceLang) ? settings.interfaceLang : "en";
  const text = renderFriendWords(sender.nickname, words, lang);
  const url = `${deps.webAppOrigin}/friends/words/?with=${senderId}&word=${first.id}`;
  let messageId: number;
  try {
    const sent = await deps.api.sendMessage(telegramId, text, {
      parse_mode: "HTML",
      // A friend may send a phrase with an address in it; its preview would bury the word.
      link_preview_options: { is_disabled: true },
      reply_markup: new InlineKeyboard().url(t("friendWordsOpen", lang), url),
    });
    messageId = sent.message_id;
  } catch (err) {
    if (isPermanentDeliveryFailure(err)) return "skipped";
    throw err;
  }
  await logDelivery(notificationDeliveryRepository, {
    userId: receiverId,
    kind: "friend_word",
    text,
    parseMode: "HTML",
    telegramMessageId: messageId,
  });
  return "sent";
}

/** One sweep, a message per friend however many words they sent. Never throws. */
export async function deliverFriendWords(deps: FriendWordDeps): Promise<void> {
  const counts = { sent: 0, skipped: 0, later: 0, failed: 0 };
  let pairs: WordPair[];
  try {
    pairs = await sharedWordRepository.untoldPairs({
      minAgeMs: TELL_AFTER_MS,
      quietMs: TELL_QUIET_MS,
      ...deps.ages,
      maxAgeMs: TELL_MAX_AGE_MS,
    });
  } catch (err) {
    logEvent("friend_word.find_failed", errorFields(err), "error");
    return;
  }
  for (const pair of pairs) {
    try {
      counts[await tellOne(deps, pair)]++;
    } catch (err) {
      counts.failed++;
      logEvent("friend_word.send_failed", { userId: pair.receiverId, ...errorFields(err) }, "error");
    }
  }
  if (pairs.length > 0) logEvent("friend_word.sweep_finished", counts);
}

/** The sweep bound to this bot, for the web's signal and the scheduler to run. Without a site to open there is nothing to tell. */
export function createFriendWordDelivery(
  api: FriendWordDeps["api"],
  services: FriendWordDeps["services"],
  webAppOrigin: string | undefined,
): () => Promise<void> {
  return () =>
    runWithTrace({ traceId: newTraceId(), source: "cron", jobName: "friend_word_delivery" }, async () => {
      if (webAppOrigin) await deliverFriendWords({ services, api, webAppOrigin, now: new Date() });
    });
}
