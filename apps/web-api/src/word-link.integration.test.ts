/** A word shared by a link with someone who is not a friend yet; real routes, real database. */
import { getDb, getLang, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { Conversation, LinkAnswer } from "@polyglot/core";
import { describe, expect, it } from "vitest";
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
  const call = (method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  await call("GET", "/api/me");
  const link = async (action: "open" | "accept", token: string) =>
    (await call("POST", `/api/friends/invite/${action}`, { token })).body as LinkAnswer;
  return {
    userId,
    call,
    open: (token: string) => link("open", token),
    accept: (token: string) => link("accept", token),
    share: async (entryId: number) =>
      (await call("POST", "/api/friends/invite/word", { entryId })).body as { token: string },
    words: async (friendId: number) =>
      ((await call("GET", `/api/friends/${friendId}/words`)).body as Conversation).words,
  };
}

async function saveWord(userId: number, original: string, meaning: string): Promise<number> {
  const lang = (code: string) => getLang(code)?.id ?? 0;
  const { id } = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: lang("cs"),
    inputType: "word",
    emoji: "🏰",
    translations: [{ targetLangId: lang("ru"), text: meaning, details: { synonyms: [], examples: [] } }],
  });
  return id;
}

async function setUp() {
  const web = await createWebHarness({ ai: deterministicTranslateAi() });
  const ann = await signIn(web, "ru", ["cs"]);
  const bob = await signIn(web, "ru", ["de"]);
  return { web, ann, bob, entryId: await saveWord(ann.userId, "zámek", "замок") };
}

describe("a word shared by a link", () => {
  it("shows the word first, then makes friends and delivers it in the languages the new friend reads", async () => {
    const { ann, bob, entryId } = await setUp();
    const { token } = await ann.share(entryId);
    const word = { original: "zámek", sourceLang: "cs", emoji: "🏰", meanings: [{ lang: "ru", text: "замок" }] };

    const seen = await bob.open(token);
    expect(seen).toMatchObject({ status: "open", word });
    // Looking makes nobody friends, and a stranger does not learn the sender's id.
    expect(seen).not.toHaveProperty("friendId");
    expect((await bob.call("GET", `/api/friends/${ann.userId}/words`)).status).toBe(404);

    expect(await bob.accept(token)).toMatchObject({ status: "friends", friendId: ann.userId });
    const [got, ...others] = await bob.words(ann.userId);
    expect(others).toEqual([]);
    expect(got).toMatchObject({ mine: false, original: "zámek", saved: false });
    expect(got?.meanings.map(({ lang }) => lang)).toEqual(["ru", "de"]);
    expect(await ann.words(bob.userId)).toMatchObject([{ mine: true, original: "zámek" }]);

    expect((await bob.call("POST", `/api/friends/${ann.userId}/words/${got?.id}/save`)).status).toBe(200);
  });

  it("delivers once however often it is taken, and to everyone who opens it", async () => {
    const { web, ann, bob, entryId } = await setUp();
    const eve = await signIn(web, "ru", ["cs"]);
    const { token } = await ann.share(entryId);
    await Promise.all([bob.accept(token), bob.accept(token)]);
    await bob.accept(token);
    await eve.accept(token);
    expect(await bob.words(ann.userId)).toHaveLength(1);
    expect(await eve.words(ann.userId)).toHaveLength(1);
  });

  it("brings the word to someone who is a friend already, and nothing to its sender", async () => {
    const { ann, bob, entryId } = await setUp();
    const invite = (await ann.call("POST", "/api/friends/invite")).body as { token: string };
    expect(await bob.accept(invite.token)).toMatchObject({ status: "friends", word: null });

    const { token } = await ann.share(entryId);
    expect(await bob.open(token)).toMatchObject({ status: "friends", word: { original: "zámek" } });
    expect(await bob.words(ann.userId)).toEqual([]);
    await bob.accept(token);
    expect(await bob.words(ann.userId)).toHaveLength(1);
    expect(await ann.accept(token)).toMatchObject({ status: "own" });
  });

  it("is one link per word and meaning, for the sender's own words only", async () => {
    const { ann, bob, entryId } = await setUp();
    const [first, again] = await Promise.all([ann.share(entryId), ann.share(entryId)]);
    expect(again.token).toBe(first.token);
    const lock = await saveWord(ann.userId, "zámek", "замок на двери");
    expect((await ann.share(lock)).token).not.toBe(first.token);
    expect((await bob.call("POST", "/api/friends/invite/word", { entryId })).status).toBe(404);
  });

  it("stops working after two weeks and when a friend is removed", async () => {
    const { ann, bob, entryId } = await setUp();
    const { token } = await ann.share(entryId);
    await bob.accept(token);
    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect(await bob.accept(token)).toEqual({ status: "expired" });

    const next = await ann.share(entryId);
    expect(next.token).not.toBe(token);
    await getDb().$client`update word_links set expires_at = now() - interval '1 minute' where user_id = ${ann.userId}`;
    expect(await bob.open(next.token)).toEqual({ status: "expired" });
  });

  it("stops a script that makes links without end", async () => {
    const { ann, entryId } = await setUp();
    await getDb().$client`
      insert into word_links (user_id, token, word, expires_at)
      select ${ann.userId}, 'w.' || ${ann.userId}::text || '-' || n, '{}'::jsonb, now() + interval '1 day'
      from generate_series(1, 100) n`;
    expect((await ann.call("POST", "/api/friends/invite/word", { entryId })).status).toBe(429);
  });
});
