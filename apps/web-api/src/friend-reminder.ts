import { type BotSignalPort, errorFields, logEvent, type SharedWordRepository, TELL_AFTER_MS } from "@polyglot/core";
import type { FriendNews } from "./friend-news.js";

interface ReminderDeps {
  friendNews: Pick<FriendNews, "openPages">;
  botSignals: BotSignalPort;
  delayMs?: number;
}

/**
 * A while after a word was sent: a receiver with the site on the screen has seen the dot, so the word counts as told;
 * for anybody else the bot is asked to write. A timer lost in a restart costs nothing but time: the bot also looks for
 * untold words whenever the database is awake.
 */
export function withFriendReminder(
  words: SharedWordRepository,
  { friendNews, botSignals, delayMs = TELL_AFTER_MS }: ReminderDeps,
): SharedWordRepository {
  const waiting = new Set<string>();

  async function remind(receiverId: number): Promise<void> {
    if (friendNews.openPages(receiverId) === 0) return botSignals.send("friend-word");
    await words.markTold(receiverId);
  }

  return {
    ...words,
    async send(senderId, receiverId, word, limit) {
      const sent = await words.send(senderId, receiverId, word, limit);
      // Several words in a row are one message. Per sender: the bot leaves out a friend whose words are all too fresh.
      const pair = `${senderId}:${receiverId}`;
      if (sent && !waiting.has(pair)) {
        waiting.add(pair);
        setTimeout(() => {
          waiting.delete(pair);
          remind(receiverId).catch((err: unknown) => logEvent("friend_word.remind_failed", errorFields(err), "warn"));
        }, delayMs).unref();
      }
      return sent;
    },
  };
}
