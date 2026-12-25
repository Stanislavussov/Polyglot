/** A word sent on the site, and a reaction to it, reaches a friend who is not there through the bot: real routes, real sweep, real database. */
import { getLang, sharedWordRepository, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import { type HistoryWord, TELL_MAX_AGE_MS, TELL_QUIET_MS } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { deliverFriendWords } from "../../bot/src/friends/friend-word.wiring.js";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

type Web = Awaited<ReturnType<typeof createWebHarness>>;

const NOON = new Date("2026-12-24T12:00:00Z");
const MIDNIGHT = new Date("2026-12-24T23:30:00Z");

async function arrangeLearner(web: Web) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSettings(userId, {
    interfaceLang: "en",
    nativeLang: "ru",
    learningLangs: ["cs"],
    lastSourceLang: null,
  });
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
  const { profile } = (await call("GET", "/api/me")).body as { profile: { nickname: string } };
  return { telegramId, userId, nickname: profile.nickname, call };
}

async function arrangeFriends() {
  const web = await createWebHarness({ ai: deterministicTranslateAi(), friendReminderMs: 0 });
  const signal = vi.fn();
  web.services.botSignals = { send: signal };
  const ann = await arrangeLearner(web);
  const bob = await arrangeLearner(web);
  const { token } = (await ann.call("POST", "/api/friends/invite")).body as { token: string };
  await bob.call("POST", "/api/friends/invite/accept", { token });

  const sendWord = async (original: string) => {
    const { id: entryId } = await vocabularyRepository.create(ann.userId, {
      original,
      sourceLangId: getLang("cs")?.id ?? 0,
      inputType: "word",
      emoji: "🏰",
      translations: [
        { targetLangId: getLang("ru")?.id ?? 0, text: "перевод", details: { synonyms: [], examples: [] } },
      ],
    });
    return (await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).body as HistoryWord;
  };
  /** One sweep of the bot; returns what it wrote to Bob, or to `reader`. Other tests' news may be told in the same sweep. */
  const sweep = async ({ now = NOON, quietMs = TELL_QUIET_MS, reader = bob } = {}) => {
    web.bot.reset();
    await deliverFriendWords({
      services: web.bot.services,
      api: web.bot.bot.api,
      webAppOrigin: "https://app.example.test",
      now,
      ages: { minAgeMs: 0, quietMs },
    });
    return web.bot.sent
      .filter(({ method, payload }) => method === "sendMessage" && Number(payload.chat_id) === reader.telegramId)
      .map(({ payload }) => payload);
  };
  const react = (word: HistoryWord, reaction: string | null) =>
    bob.call("PATCH", `/api/friends/${ann.userId}/words/${word.id}`, { reaction });
  return { web, ann, bob, signal, sendWord, react, sweep };
}

describe("a friend's word in Telegram", () => {
  it("names the friend, shows the words and opens the first new one, once", async () => {
    const { ann, bob, signal, sendWord, sweep } = await arrangeFriends();
    const first = await sendWord("zámek");
    await sendWord("hrad");
    await vi.waitFor(() => expect(signal).toHaveBeenCalledWith("friend-word"));

    const [message, ...rest] = await sweep();
    expect(rest).toEqual([]);
    expect(message?.text).toBe(`New words from ${ann.nickname}\n\n🏰 <b>zámek</b>\n🏰 <b>hrad</b>`);
    expect(message?.reply_markup).toEqual({
      inline_keyboard: [
        [{ text: "Open", url: `https://app.example.test/friends/words/?with=${ann.userId}&word=${first.id}` }],
      ],
    });
    expect(await sweep()).toEqual([]);
    // Telling is not reading: the dot stays on the site.
    expect((await bob.call("GET", "/api/friends/counts")).body).toMatchObject({ newWords: 2 });
  });

  it("leaves it to the site while the friend has it open", async () => {
    const { web, bob, signal, sendWord, sweep } = await arrangeFriends();
    const close = web.services.friendNews.listen(bob.userId, () => undefined);
    await sendWord("zámek");
    await vi.waitFor(async () => {
      const untold = await sharedWordRepository.untoldPairs({ minAgeMs: 0, maxAgeMs: TELL_MAX_AGE_MS, quietMs: 0 });
      expect(untold.filter(({ receiverId }) => receiverId === bob.userId)).toEqual([]);
    });
    close();
    expect(signal).not.toHaveBeenCalledWith("friend-word");
    expect(await sweep()).toEqual([]);
  });

  it("says nothing about a word already seen", async () => {
    const { ann, bob, sendWord, sweep } = await arrangeFriends();
    await sendWord("zámek");
    await bob.call("POST", `/api/friends/${ann.userId}/words/seen`);
    expect(await sweep()).toEqual([]);
  });

  it("writes again within the hour only to a friend who opened the last ones", async () => {
    const { ann, bob, sendWord, sweep } = await arrangeFriends();
    await sendWord("zámek");
    expect(await sweep()).toHaveLength(1);
    await sendWord("hrad");
    expect(await sweep()).toEqual([]);

    await bob.call("POST", `/api/friends/${ann.userId}/words/seen`);
    await sendWord("most");
    expect(await sweep()).toHaveLength(1);

    await sendWord("řeka");
    expect(await sweep()).toEqual([]);
    // The hour is over.
    const [message] = await sweep({ quietMs: 0 });
    expect(message?.text).toContain("řeka");
  });

  it("waits out the night", async () => {
    const { sendWord, sweep } = await arrangeFriends();
    await sendWord("zámek");
    expect(await sweep({ now: MIDNIGHT })).toEqual([]);
    expect(await sweep()).toHaveLength(1);
  });

  it("does not write to a learner who switched notifications off, nor about a former friend", async () => {
    const off = await arrangeFriends();
    await off.web.bot.services.notificationRepository.updatePrefs(off.bob.userId, { notificationEnabled: false });
    await off.sendWord("zámek");
    expect(await off.sweep()).toEqual([]);

    const over = await arrangeFriends();
    await over.sendWord("zámek");
    await over.web.call(
      (await over.web.login(over.bob.telegramId)).cookie,
      "DELETE",
      `/api/friends/${over.ann.userId}`,
    );
    expect(await over.sweep()).toEqual([]);
  });
});

describe("a friend's reaction in Telegram", () => {
  it("names the friend, shows the reactions and opens the word, once", async () => {
    const { ann, bob, signal, sendWord, react, sweep } = await arrangeFriends();
    const first = await sendWord("zámek");
    const second = await sendWord("hrad");
    await vi.waitFor(() => expect(signal).toHaveBeenCalled());
    signal.mockClear();
    await react(first, "❤️");
    await react(second, "🤯");
    await vi.waitFor(() => expect(signal).toHaveBeenCalledWith("friend-word"));

    const [message, ...rest] = await sweep({ reader: ann });
    expect(rest).toEqual([]);
    expect(message?.text).toBe(`Reactions from ${bob.nickname}\n\n❤️ <b>zámek</b>\n🤯 <b>hrad</b>`);
    expect(message?.reply_markup).toEqual({
      inline_keyboard: [
        [{ text: "Open", url: `https://app.example.test/friends/words/?with=${bob.userId}&word=${first.id}` }],
      ],
    });
    expect(await sweep({ reader: ann, quietMs: 0 })).toEqual([]);

    // On the site it waits until the history is opened.
    expect((await ann.call("GET", "/api/friends/counts")).body).toMatchObject({ newWords: 0, newReactions: 2 });
    expect((await ann.call("GET", "/api/friends")).body).toMatchObject({ items: [{ newReactions: 2 }] });
    expect((await ann.call("POST", `/api/friends/${bob.userId}/words/seen`)).body).toEqual({
      newWords: 0,
      newReactions: 0,
    });
  });

  it("says nothing about a reaction seen, taken back or put again", async () => {
    const { ann, bob, sendWord, react, sweep } = await arrangeFriends();
    const word = await sendWord("zámek");
    await react(word, "❤️");
    await react(word, null);
    expect(await sweep({ reader: ann })).toEqual([]);

    await react(word, "❤️");
    await ann.call("POST", `/api/friends/${bob.userId}/words/seen`);
    await react(word, "❤️");
    expect(await sweep({ reader: ann })).toEqual([]);

    await react(word, "🤯");
    expect(await sweep({ reader: ann })).toHaveLength(1);
    await react(word, null);
    await react(word, "❤️");
    expect(await sweep({ reader: ann, quietMs: 0 })).toEqual([]);
  });

  it("keeps the rules of words: a quiet hour, the night, the switch, friends only", async () => {
    const { web, ann, bob, sendWord, react, sweep } = await arrangeFriends();
    const words = [await sendWord("zámek"), await sendWord("hrad"), await sendWord("most"), await sendWord("řeka")];
    const reactTo = async (index: number) => {
      const word = words[index];
      if (word) await react(word, "❤️");
    };
    await reactTo(0);
    expect(await sweep({ reader: ann, now: MIDNIGHT })).toEqual([]);
    expect(await sweep({ reader: ann })).toHaveLength(1);
    await reactTo(1);
    expect(await sweep({ reader: ann })).toEqual([]);
    expect(await sweep({ reader: ann, quietMs: 0 })).toHaveLength(1);

    await web.bot.services.notificationRepository.updatePrefs(ann.userId, { notificationEnabled: false });
    await reactTo(2);
    expect(await sweep({ reader: ann, quietMs: 0 })).toEqual([]);
    await web.bot.services.notificationRepository.updatePrefs(ann.userId, { notificationEnabled: true });
    await reactTo(3);
    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect(await sweep({ reader: ann, quietMs: 0 })).toEqual([]);
    expect((await ann.call("GET", "/api/friends/counts")).body).toMatchObject({ newReactions: 0 });
  });
});
