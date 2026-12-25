import type { SharedWord, SharedWordRepository, WordToShare } from "@polyglot/core";
import { TELL_AFTER_MS } from "@polyglot/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFriendNews } from "./friend-news.js";
import { withFriendReminder } from "./friend-reminder.js";

const ANN = 1;
const BOB = 2;
const EVE = 3;
const LIMIT = { since: new Date(0), words: 10 };
const WORD: WordToShare = { original: "zámek", sourceLang: "cs", inputType: "word", emoji: null, translations: [] };

describe("telling a friend about a word", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setUp() {
    const send = vi.fn<SharedWordRepository["send"]>(async () => ({ id: 1 }) as SharedWord);
    const markTold = vi.fn<SharedWordRepository["markTold"]>(async () => []);
    const setReaction = vi.fn<SharedWordRepository["setReaction"]>(async () => ({ senderId: ANN, receiverId: BOB }));
    const markReactionsTold = vi.fn<SharedWordRepository["markReactionsTold"]>(async () => []);
    const signal = vi.fn();
    const friendNews = createFriendNews();
    const stored = { send, markTold, setReaction, markReactionsTold };
    const words = withFriendReminder(stored as Partial<SharedWordRepository> as SharedWordRepository, {
      friendNews,
      botSignals: { send: signal },
    });
    return { words, send, markTold, markReactionsTold, signal, friendNews };
  }

  it("asks the bot once for several words in a row, and only after a while", async () => {
    const { words, signal } = setUp();
    await words.send(ANN, BOB, WORD, LIMIT);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS / 2);
    await words.send(ANN, BOB, WORD, LIMIT);
    expect(signal).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS * 5);
    expect(signal.mock.calls).toEqual([["friend-word"]]);
    await words.send(ANN, BOB, WORD, LIMIT);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(signal).toHaveBeenCalledTimes(2);
  });

  it("leaves the bot out of it while the receiver has the site open", async () => {
    const { words, signal, markTold, friendNews } = setUp();
    const close = friendNews.listen(BOB, () => undefined);
    await words.send(ANN, BOB, WORD, LIMIT);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(markTold).toHaveBeenCalledWith(BOB);
    expect(signal).not.toHaveBeenCalled();

    close();
    friendNews.listen(EVE, () => undefined);
    await words.send(ANN, BOB, WORD, LIMIT);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(signal).toHaveBeenCalledTimes(1);
  });

  it("tells the sender of a reaction the same way, and nobody of one taken back", async () => {
    const { words, signal, markReactionsTold, friendNews } = setUp();
    await words.setReaction(1, null);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(signal).not.toHaveBeenCalled();
    await words.setReaction(1, "❤️");
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(signal.mock.calls).toEqual([["friend-word"]]);

    friendNews.listen(ANN, () => undefined);
    await words.setReaction(1, "🤯");
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(markReactionsTold).toHaveBeenCalledWith(ANN);
    expect(signal).toHaveBeenCalledTimes(1);
  });

  it("does nothing for a word that was not sent", async () => {
    const { words, send, signal } = setUp();
    send.mockResolvedValue(null);
    await words.send(ANN, BOB, WORD, LIMIT);
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS);
    expect(signal).not.toHaveBeenCalled();
  });
});
