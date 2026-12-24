/** An open page learns that friends did something without asking the database: real routes, real database. */
import { getLang, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import type { Friend, HistoryWord } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

type Web = Awaited<ReturnType<typeof createWebHarness>>;

async function openPage(web: Web, learningLangs: string[]) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSettings(userId, {
    interfaceLang: "en",
    nativeLang: "ru",
    learningLangs,
    lastSourceLang: null,
  });
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  const { profile } = (await call("GET", "/api/me")).body as { profile: { nickname: string } };
  const ask = async () => ((await call("GET", "/api/friends/news")).body as { stamp: string }).stamp;
  let seen = await ask();
  /** Whether anything changed since the last time it was asked. */
  const news = async () => {
    const before = seen;
    seen = await ask();
    return seen !== before;
  };
  return { userId, nickname: profile.nickname, call, news };
}

describe("news from friends", () => {
  it("comes with a request, a yes, a word, its translation, a reaction and the end of a friendship", async () => {
    const web = await createWebHarness({ ai: deterministicTranslateAi() });
    const ann = await openPage(web, ["cs"]);
    const bob = await openPage(web, ["de"]);
    const eve = await openPage(web, ["de"]);
    expect(await bob.news()).toBe(false);

    await ann.call("POST", "/api/friends", { nickname: bob.nickname });
    expect(await bob.news()).toBe(true);
    expect(await bob.news()).toBe(false);
    await ann.news();
    await bob.call("POST", `/api/friends/${ann.userId}/answer`, { accept: true });
    expect(await ann.news()).toBe(true);
    await bob.news();

    const { id: entryId } = await vocabularyRepository.create(ann.userId, {
      original: "zámek",
      sourceLangId: getLang("cs")?.id ?? 0,
      inputType: "word",
      emoji: "🏰",
      translations: [{ targetLangId: getLang("ru")?.id ?? 0, text: "замок", details: { synonyms: [], examples: [] } }],
    });
    const setTranslations = vi.spyOn(web.services.sharedWordRepository, "setTranslations");
    const { id } = (await ann.call("POST", `/api/friends/${bob.userId}/words`, { entryId })).body as HistoryWord;
    expect(await bob.news()).toBe(true);
    // The German comes after the send has answered.
    await vi.waitFor(() => expect(setTranslations).toHaveResolved());
    await bob.call("POST", `/api/friends/${ann.userId}/words/seen`);
    await bob.news();
    // Reading is not news, or an open page would refresh itself for ever.
    await bob.call("GET", `/api/friends/${ann.userId}/words`);
    await bob.call("POST", `/api/friends/${ann.userId}/words/seen`);
    expect(await bob.news()).toBe(false);

    expect(await ann.news()).toBe(false);
    await bob.call("PATCH", `/api/friends/${ann.userId}/words/${id}`, { reaction: "🤯" });
    expect(await ann.news()).toBe(true);

    await ann.call("DELETE", `/api/friends/${bob.userId}`);
    expect(await bob.news()).toBe(true);
    expect(await eve.news()).toBe(false);
  });

  it("does not let the sender notice that a request was declined", async () => {
    const web = await createWebHarness();
    const ann = await openPage(web, ["cs"]);
    const bob = await openPage(web, ["de"]);
    await ann.call("POST", "/api/friends", { nickname: bob.nickname });
    await ann.news();

    await bob.call("POST", `/api/friends/${ann.userId}/answer`, { accept: false });
    expect(await ann.news()).toBe(false);
    const { items } = (await ann.call("GET", "/api/friends")).body as { items: Friend[] };
    expect(items).toMatchObject([{ state: "outgoing" }]);
  });

  it("comes with an invitation to a shared dictionary, and when it is taken back", async () => {
    const web = await createWebHarness();
    const ann = await openPage(web, ["cs"]);
    const bob = await openPage(web, ["cs"]);
    const { token } = (await ann.call("POST", "/api/friends/invite")).body as { token: string };
    await bob.call("POST", "/api/friends/invite/accept", { token });
    expect(await ann.news()).toBe(true);
    await bob.news();

    const { id } = await web.bot.services.vocabularyDictionaryRepository.create(ann.userId, "Kitchen", null);
    await ann.call("POST", `/api/dictionaries/${id}/people`, { friendId: bob.userId });
    expect(await bob.news()).toBe(true);
    await ann.call("DELETE", `/api/dictionaries/${id}/people/${bob.userId}`);
    expect(await bob.news()).toBe(true);
  });

  it("asks for a session but never the database", async () => {
    const web = await createWebHarness();
    const { call } = await openPage(web, ["cs"]);
    expect((await web.call("", "GET", "/api/friends/news")).status).toBe(401);

    const find = vi.spyOn(web.bot.services.userRepository, "findById");
    expect((await call("GET", "/api/friends/news")).status).toBe(200);
    expect(find).not.toHaveBeenCalled();
    find.mockRestore();
  });
});
