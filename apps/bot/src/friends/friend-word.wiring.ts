/**
 * "A friend sent you a word" and "a friend reacted to your word" in Telegram, for a learner who did not have the site
 * open. The web signals once the news has waited a while (`friend-reminder.ts` there); the scheduler runs the same sweep
 * whenever the database is awake, which catches a lost signal and brings what waited out the night.
 *
 * News is claimed before the message is sent, so a failed send is not retried: it is still on the site, and a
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
  type SupportedLang,
  TELL_AFTER_MS,
  TELL_MAX_AGE_MS,
  TELL_QUIET_MS,
  type TellingAges,
  t,
} from "@polyglot/core";
import { type Api, InlineKeyboard, type RawApi } from "grammy";
import { logDelivery } from "../notifications/delivery-log.js";
import { renderFriendReactions, renderFriendWords } from "../renderers/friend-word.renderer.js";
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

/** Who is told, and whose doing it is. */
interface Pair {
  learnerId: number;
  friendId: number;
}

interface FriendNewsKind {
  kind: "friend_word" | "friend_reaction";
  waiting(ages: TellingAges): Promise<Pair[]>;
  /** Marks a pair's news as told. Null when there is none left; `wordId` is the word the button opens. */
  claim(pair: Pair): Promise<{ wordId: number; render: (nickname: string, lang: SupportedLang) => string } | null>;
}

const NEWS: readonly FriendNewsKind[] = [
  {
    kind: "friend_word",
    waiting: async (ages) =>
      (await sharedWordRepository.untoldPairs(ages)).map((pair) => ({
        learnerId: pair.receiverId,
        friendId: pair.senderId,
      })),
    async claim({ learnerId, friendId }) {
      const words = await sharedWordRepository.markTold(learnerId, friendId);
      return words[0]
        ? { wordId: words[0].id, render: (nickname, lang) => renderFriendWords(nickname, words, lang) }
        : null;
    },
  },
  {
    kind: "friend_reaction",
    waiting: async (ages) =>
      (await sharedWordRepository.untoldReactionPairs(ages)).map((pair) => ({
        learnerId: pair.senderId,
        friendId: pair.receiverId,
      })),
    async claim({ learnerId, friendId }) {
      const words = await sharedWordRepository.markReactionsTold(learnerId, friendId);
      return words[0]
        ? { wordId: words[0].id, render: (nickname, lang) => renderFriendReactions(nickname, words, lang) }
        : null;
    },
  },
];

async function tellOne(deps: FriendWordDeps, news: FriendNewsKind, pair: Pair): Promise<Outcome> {
  const { learnerId, friendId } = pair;
  const { userRepository } = deps.services;
  const [telegramId, settings, friend] = await Promise.all([
    userRepository.getTelegramIdById(learnerId),
    userRepository.getSettings(learnerId),
    learnerProfileRepository.get(friendId),
  ]);
  if (telegramId !== null && isNight(deps.now, settings?.timezone)) return "later";
  const claimed = await news.claim(pair);
  // Opened meanwhile; signed up on the web without Telegram; or asked for no messages.
  if (!claimed || telegramId === null || settings?.notificationEnabled === false || !friend) return "skipped";

  const lang = settings && isSupported(settings.interfaceLang) ? settings.interfaceLang : "en";
  const text = claimed.render(friend.nickname, lang);
  const url = `${deps.webAppOrigin}/friends/words/?with=${friendId}&word=${claimed.wordId}`;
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
    userId: learnerId,
    kind: news.kind,
    text,
    parseMode: "HTML",
    telegramMessageId: messageId,
  });
  return "sent";
}

async function deliverNews(deps: FriendWordDeps, news: FriendNewsKind): Promise<void> {
  const counts = { sent: 0, skipped: 0, later: 0, failed: 0 };
  let pairs: Pair[];
  try {
    pairs = await news.waiting({
      minAgeMs: TELL_AFTER_MS,
      quietMs: TELL_QUIET_MS,
      ...deps.ages,
      maxAgeMs: TELL_MAX_AGE_MS,
    });
  } catch (err) {
    logEvent(`${news.kind}.find_failed`, errorFields(err), "error");
    return;
  }
  for (const pair of pairs) {
    try {
      counts[await tellOne(deps, news, pair)]++;
    } catch (err) {
      counts.failed++;
      logEvent(`${news.kind}.send_failed`, { userId: pair.learnerId, ...errorFields(err) }, "error");
    }
  }
  if (pairs.length > 0) logEvent(`${news.kind}.sweep_finished`, counts);
}

/** One sweep: a message per friend about their words and one about their reactions, however many there are. Never throws. */
export async function deliverFriendWords(deps: FriendWordDeps): Promise<void> {
  for (const news of NEWS) await deliverNews(deps, news);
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
