/** Words between friends on the web: send, see in one's own languages, react, save; real routes, real database. */
import { getDb, getLang, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { Conversation, Friend, HistoryWord } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

type Web = Awaited<ReturnType<typeof createWebHarness>>;

async function signIn(web: Web, nativeLang: string, learningLangs: string[]) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSettings(userId, { interfaceLang: "en", nativeLang, learningLangs, lastSourceLang: null });
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  await call("GET", "/api/me");
  return {
    userId,
    call,
    words: async (friendId: number) =>
      ((await call("GET", `/api/friends/${friendId}/words`)).body as Conversation).words,
    newWords: async () => ((await call("GET", "/api/me")).body as { newWords: number }).newWords,
  };
}
type Person = Awaited<ReturnType<typeof signIn>>;

async function befriend(one: Person, other: Person): Promise<void> {
  const { token } = (await one.call("POST", "/api/friends/invite")).body as { token: string };
  await other.call("POST", "/api/friends/invite/accept", { token });
}

async function saveCastle(userId: number): Promise<number> {
  const lang = (code: string) => getLang(code)?.id ?? 0;
  const { id } = await vocabularyRepository.create(userId, {
    original: "zámek",
    sourceLangId: lang("cs"),
    inputType: "word",
    emoji: "🏰",
    translations: [{ targetLangId: lang("ru"), text: "замок", details: { synonyms: [], examples: [] } }],
  });
  return id;
}

async function pair() {
  const web = await createWebHarness({ ai: deterministicTranslateAi() });
  const ann = await signIn(web, "ru", ["cs"]);
  const bob = await signIn(web, "ru", ["de"]);
  return { web, ann, bob, entryId: await saveCastle(ann.userId) };
}

describe("words between friends", () => {
  it("reaches a friend in the languages they read, takes a reaction and is saved in the one they learn", async () => {
    const { ann, bob, entryId } = await pair();
    await befriend(ann, bob);

    const sent = await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId });
    expect(sent.status).toBe(201);
    const { id } = sent.body as HistoryWord;
    expect(await bob.newWords()).toBe(1);
    const people = (await bob.call("GET", "/api/friends")).body as { items: (Friend & { newWords: number })[] };
    expect(people.items).toMatchObject([{ id: ann.userId, newWords: 1 }]);

    // The German for Bob, who learns no Czech, comes after the send has answered.
    const [got] = await vi.waitFor(async () => {
      const words = await bob.words(ann.userId);
      expect(words[0]?.meanings).toHaveLength(2);
      return words;
    });
    const german = got?.meanings[1]?.text;
    expect(got).toMatchObject({ mine: false, original: "zámek", savesAs: german, saved: false });
    expect(got?.meanings[0]).toEqual({ lang: "ru", text: "замок" });

    await bob.call("POST", `/api/friends/${ann.userId}/words/seen`);
    expect(await bob.newWords()).toBe(0);

    const word = `/api/friends/${ann.userId}/words/${id}`;
    expect((await bob.call("PATCH", word, { reaction: "🤯" })).status).toBe(204);
    expect((await bob.call("PATCH", word, { reaction: "wow" })).status).toBe(400);
    expect(await ann.words(bob.userId)).toMatchObject([{ mine: true, reaction: "🤯" }]);

    const saved = await bob.call("POST", `${word}/save`);
    const entry = await vocabularyRepository.findById((saved.body as { entryId: number }).entryId);
    expect(entry).toMatchObject({ userId: bob.userId, original: german, sourceLangId: getLang("de")?.id });
    expect((await bob.words(ann.userId))[0]?.saved).toBe(true);

    // Removed from the dictionary, the word offers Save again, and saving brings the same entry back.
    await bob.call("DELETE", `/api/dictionary/${entry?.id}`);
    expect((await bob.words(ann.userId))[0]?.saved).toBe(false);
    expect((await bob.call("POST", `${word}/save`)).body).toEqual({ entryId: entry?.id });
    expect((await bob.words(ann.userId))[0]?.saved).toBe(true);
  });

  it("counts a friend's reactions until the sender opens the history", async () => {
    const { ann, bob, entryId } = await pair();
    await befriend(ann, bob);
    const { id } = (await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).body as HistoryWord;
    const react = (reaction: string | null) =>
      bob.call("PATCH", `/api/friends/${ann.userId}/words/${id}`, { reaction });
    const count = async () =>
      ((await ann.call("GET", "/api/friends/counts")).body as { newReactions: number }).newReactions;

    await react("❤️");
    expect(await count()).toBe(1);
    expect((await ann.call("GET", "/api/friends")).body).toMatchObject({ items: [{ newReactions: 1 }] });
    await react(null);
    expect(await count()).toBe(0);

    await react("❤️");
    expect((await ann.call("POST", `/api/friends/${bob.userId}/words/seen`)).body).toEqual({
      newWords: 0,
      newReactions: 0,
    });
    // The same one again is no news; another one is.
    await react("❤️");
    expect(await count()).toBe(0);
    await react("🤯");
    expect(await count()).toBe(1);

    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect(await count()).toBe(0);
  });

  it("lets nobody but friends send, read or react, and only the receiver react", async () => {
    const { web, ann, bob, entryId } = await pair();
    const eve = await signIn(web, "ru", ["cs"]);
    expect((await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).status).toBe(404);

    await befriend(ann, bob);
    const { id } = (await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).body as HistoryWord;
    // Another learner's entry is not theirs to send.
    expect((await bob.call("POST", `/api/friends/${ann.userId}/words`, { entryId })).status).toBe(404);
    expect((await eve.call("GET", `/api/friends/${ann.userId}/words`)).status).toBe(404);
    expect((await ann.call("PATCH", `/api/friends/${bob.userId}/words/${id}`, { reaction: "👍" })).status).toBe(404);
    expect((await eve.call("PATCH", `/api/friends/${ann.userId}/words/${id}`, { reaction: "👍" })).status).toBe(404);

    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect((await bob.call("GET", `/api/friends/${ann.userId}/words`)).status).toBe(404);
    expect(await bob.newWords()).toBe(0);
  });

  it("pages back through a long history and stops a flood", async () => {
    const { ann, bob, entryId } = await pair();
    await befriend(ann, bob);
    await getDb().$client`
      insert into shared_words (sender_id, receiver_id, original, source_lang, input_type, translations)
      select ${ann.userId}, ${bob.userId}, 'w' || n, 'cs', 'word', '[{"lang":"ru","text":"x"}]'::jsonb
      from generate_series(1, 100) n`;
    expect((await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).status).toBe(429);

    const url = `/api/friends/${ann.userId}/words`;
    const first = (await bob.call("GET", url)).body as Conversation;
    expect([first.words.length, first.more, first.words[0]?.original]).toEqual([30, true, "w100"]);
    const older = (await bob.call("GET", `${url}?before=${first.words.at(-1)?.id}`)).body as Conversation;
    expect(older.words[0]?.original).toBe("w70");
  });
});
