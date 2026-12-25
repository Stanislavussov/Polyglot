import { type BotSignalPort, errorFields, logEvent, type SharedWordRepository, TELL_AFTER_MS } from "@polyglot/core";
import type { FriendNews } from "./friend-news.js";

interface ReminderDeps {
  friendNews: Pick<FriendNews, "openPages">;
  botSignals: BotSignalPort;
  delayMs?: number;
}

/**
 * A while after a word was sent or got a reaction: a learner with the site on the screen has seen the dot, so the news
 * counts as told; for anybody else the bot is asked to write. A timer lost in a restart costs nothing but time: the bot also looks for
 * untold news whenever the database is awake.
 */
export function withFriendReminder(
  words: SharedWordRepository,
  { friendNews, botSignals, delayMs = TELL_AFTER_MS }: ReminderDeps,
): SharedWordRepository {
  const waiting = new Set<number>();

  async function remind(learnerId: number): Promise<void> {
    waiting.delete(learnerId);
    if (friendNews.openPages(learnerId) === 0) return botSignals.send("friend-word");
    await words.markTold(learnerId);
    await words.markReactionsTold(learnerId);
  }

  function remindLater(learnerId: number): void {
    // Several words or reactions in a row are one message.
    if (waiting.has(learnerId)) return;
    waiting.add(learnerId);
    setTimeout(() => {
      remind(learnerId).catch((err: unknown) => logEvent("friend_word.remind_failed", errorFields(err), "warn"));
    }, delayMs).unref();
  }

  return {
    ...words,
    async send(senderId, receiverId, word, limit) {
      const sent = await words.send(senderId, receiverId, word, limit);
      if (sent) remindLater(receiverId);
      return sent;
    },
    async setReaction(id, reaction) {
      const word = await words.setReaction(id, reaction);
      if (word && reaction !== null) remindLater(word.senderId);
      return word;
    },
  };
}
