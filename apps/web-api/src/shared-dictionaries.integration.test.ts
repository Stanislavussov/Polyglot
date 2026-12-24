/** Shared dictionaries on the web: invite, join, everybody adds, the admin manages; real routes, real database. */
import { getLang, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import {
  DEFAULT_MOTIVATION_CONFIG,
  type DictionaryInvitation,
  type DictionaryPeople,
  type FriendCard,
} from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

type Web = Awaited<ReturnType<typeof createWebHarness>>;
interface Listed {
  items: { id: number; original: string; sourceLang: string }[];
}

async function signIn(web: Web, learningLangs: string[]) {
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId);
  await userRepository.updateSettings(userId, {
    interfaceLang: "en",
    nativeLang: "ru",
    learningLangs,
    lastSourceLang: null,
  });
  const { cookie } = await web.login(telegramId);
  const call = async <T = unknown>(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) => {
    const answer = await web.call(cookie, method, url, payload);
    return { status: answer.status, body: answer.body as T };
  };
  await call("GET", "/api/me");
  return {
    userId,
    call,
    createDictionary: async (name: string) =>
      (await call<{ id: number }>("POST", "/api/dictionaries", { name })).body.id,
    save: async (original: string, text: string) => {
      const lang = (code: string) => getLang(code)?.id ?? 0;
      const { id } = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: lang("cs"),
        inputType: "word",
        translations: [{ targetLangId: lang("ru"), text, details: { synonyms: [], examples: [] } }],
      });
      return id;
    },
    put: (entryId: number, to: number) => call("POST", `/api/dictionary/${entryId}/dictionaries`, { to }),
    words: async (dictionaryId: number) =>
      (await call<Listed>("GET", `/api/dictionary?dictionary=${dictionaryId}&sort=alpha`)).body.items,
    invitations: async () =>
      (await call<{ items: DictionaryInvitation[] }>("GET", "/api/dictionary-invitations")).body.items,
  };
}
type Person = Awaited<ReturnType<typeof signIn>>;

async function befriend(one: Person, other: Person): Promise<void> {
  const { token } = (await one.call<{ token: string }>("POST", "/api/friends/invite")).body;
  await other.call("POST", "/api/friends/invite/accept", { token });
}

const originals = (words: Listed["items"]) => words.map((word) => word.original);

/** Ann's "Kitchen" with one word, joined by Bob, who learns German and no Czech, and by Cyril, who learns Czech. */
async function kitchen() {
  const web = await createWebHarness({
    ai: deterministicTranslateAi(),
    settings: { getMotivationConfig: async () => ({ ...DEFAULT_MOTIVATION_CONFIG, enabled: true }) },
  });
  const [ann, bob, cyril] = [await signIn(web, ["cs"]), await signIn(web, ["de"]), await signIn(web, ["cs"])];
  await befriend(ann, bob);
  await befriend(ann, cyril);
  const annsId = await ann.createDictionary("Kitchen");
  await ann.put(await ann.save("hrnec", "кастрюля"), annsId);
  const join = async (person: Person) => {
    expect((await ann.call("POST", `/api/dictionaries/${annsId}/people`, { friendId: person.userId })).status).toBe(
      200,
    );
    const [invitation] = await person.invitations();
    const answer = await person.call<{ dictionaryId: number }>(
      "POST",
      `/api/dictionary-invitations/${invitation?.sharedId}`,
      { accept: true },
    );
    return answer.body.dictionaryId;
  };
  return { web, ann, bob, cyril, annsId, join };
}

describe("shared dictionaries", () => {
  it("makes a new one for a friend in one step, and keeps nothing when the friend cannot be invited", async () => {
    const { ann, bob, cyril } = await kitchen();
    const create = (person: Person, friend: Person, name: string) =>
      person.call<{ dictionaryId: number }>("POST", `/api/friends/${friend.userId}/dictionaries`, { name, icon: "🌍" });
    const names = async (person: Person) =>
      (await person.call<{ items: { name: string }[] }>("GET", "/api/dictionaries")).body.items.map(({ name }) => name);

    const made = await create(ann, bob, "Trip");
    expect(made.status).toBe(201);
    const shared = async (person: Person, friend: Person) =>
      (await person.call<FriendCard>("GET", `/api/friends/${friend.userId}`)).body.dictionaries;
    expect(await shared(ann, bob)).toEqual([{ id: made.body.dictionaryId, name: "Trip", icon: "🌍", joined: false }]);
    // Nothing of Bob's own yet: he sees the invitation instead.
    expect(await shared(bob, ann)).toEqual([]);
    const [invitation] = await bob.invitations();
    expect(invitation).toMatchObject({ name: "Trip", icon: "🌍", words: 0 });

    const stamp = async () => (await ann.call<{ stamp: string }>("GET", "/api/friends/news")).body.stamp;
    const before = await stamp();
    await bob.call("POST", `/api/dictionary-invitations/${invitation?.sharedId}`, { accept: true });
    expect(await stamp()).not.toBe(before);
    expect(await shared(ann, bob)).toMatchObject([{ name: "Trip", joined: true }]);

    expect(await create(ann, bob, "trip")).toMatchObject({ status: 400, body: { code: "invalid_name" } });
    // Bob and Cyril are not friends.
    expect((await create(bob, cyril, "Secret")).status).toBe(404);
    expect(await names(bob)).not.toContain("Secret");
  });

  it("gives every member each word as their own, in the languages they learn, and lets them review it", async () => {
    const { ann, bob, cyril, annsId, join } = await kitchen();
    await bob.createDictionary("Kitchen");
    const bobsId = await join(bob);
    const cyrilsId = await join(cyril);

    const listed = (
      await bob.call<{ items: { id: number; name: string; shared: boolean }[] }>("GET", "/api/dictionaries")
    ).body.items;
    expect(listed.find((dictionary) => dictionary.id === bobsId)).toMatchObject({ name: "Kitchen 2", shared: true });
    await vi.waitFor(async () => expect(await bob.words(bobsId)).toMatchObject([{ sourceLang: "de" }]));
    await vi.waitFor(async () => expect(originals(await cyril.words(cyrilsId))).toEqual(["hrnec"]));

    // Any member adds, and everybody gets it.
    expect((await cyril.put(await cyril.save("nůž", "нож"), cyrilsId)).body).toMatchObject({ full: false });
    await vi.waitFor(async () => expect(originals(await ann.words(annsId))).toEqual(["hrnec", "nůž"]));

    // Review of one dictionary leaves the learner's other words out.
    await cyril.save("strom", "дерево");
    const deck = async (dictionary: string) => {
      const seen: number[] = [];
      for (;;) {
        const { card } = (
          await cyril.call<{ card: { entryId: number } | null }>(
            "GET",
            `/api/review/next?seen=${seen.join(",")}${dictionary}`,
          )
        ).body;
        if (!card) return seen;
        seen.push(card.entryId);
      }
    };
    const shared = (await cyril.words(cyrilsId)).map((word) => word.id);
    expect((await deck(`&dictionary=${cyrilsId}`)).sort()).toEqual(shared.sort());
    expect(await deck("")).toHaveLength(3);
  });

  it("takes several words from the learner's other dictionaries as links, and gives them to every member", async () => {
    const { ann, bob, cyril, annsId, join } = await kitchen();
    const cyrilsId = await join(cyril);
    const knife = await ann.save("nůž", "нож");
    const plate = await ann.save("talíř", "тарелка");
    await ann.save("strom", "дерево");
    const homeId = await ann.createDictionary("Home");
    await ann.put(knife, homeId);
    const offered = async (from = "") =>
      originals((await ann.call<Listed>("GET", `/api/dictionary?notIn=${annsId}&sort=alpha${from}`)).body.items);
    // Without a source, every word of hers that Kitchen lacks.
    expect(await offered()).toEqual(["nůž", "strom", "talíř"]);
    expect(await offered(`&dictionary=${homeId}`)).toEqual(["nůž"]);

    const add = (person: Person, to: number, entryIds: number[]) =>
      person.call("POST", `/api/dictionaries/${to}/entries`, { entryIds });
    const bobs = await bob.save("okno", "окно");
    // Somebody else's word is left out, and a word sent twice counts once.
    expect((await add(ann, annsId, [knife, plate, bobs])).body).toEqual({ added: 2, full: false });
    expect((await add(ann, annsId, [knife])).body).toEqual({ added: 0, full: false });
    expect(originals(await ann.words(annsId))).toEqual(["hrnec", "nůž", "talíř"]);
    // The very same entry, still in the dictionary it came from.
    expect((await ann.words(homeId)).map((word) => word.id)).toEqual([knife]);
    expect((await ann.words(annsId)).map((word) => word.id)).toContain(knife);
    expect(await offered()).toEqual(["strom"]);
    await vi.waitFor(async () => expect(originals(await cyril.words(cyrilsId))).toEqual(["hrnec", "nůž", "talíř"]));

    expect((await add(bob, annsId, [bobs])).status).toBe(404);
    expect((await add(ann, annsId, [])).status).toBe(400);
  });

  it("lets a member remove a word for themselves and the admin for everybody, and nobody loses it", async () => {
    const { ann, bob, cyril, annsId, join } = await kitchen();
    const cyrilsId = await join(cyril);
    await vi.waitFor(async () => expect(await cyril.words(cyrilsId)).toHaveLength(1));
    const [mine] = await cyril.words(cyrilsId);
    await cyril.call("DELETE", `/api/dictionary/${mine?.id}?dictionary=${cyrilsId}`);
    expect(await ann.words(annsId)).toHaveLength(1);
    expect(await cyril.words(cyrilsId)).toHaveLength(0);

    const bobsId = await join(bob);
    await vi.waitFor(async () => expect(await bob.words(bobsId)).toHaveLength(1));
    const [bobs] = await bob.words(bobsId);
    const [anns] = await ann.words(annsId);
    await ann.call("DELETE", `/api/dictionary/${anns?.id}?dictionary=${annsId}`);
    expect(await ann.words(annsId)).toHaveLength(0);
    expect(await bob.words(bobsId)).toHaveLength(0);
    // Still among Bob's own words.
    expect((await bob.call("GET", `/api/dictionary/${bobs?.id}`)).status).toBe(200);

    // Undo brings it back to everybody, Cyril included: it is a new word of the dictionary.
    await ann.call("POST", `/api/dictionary/${anns?.id}/restore?dictionary=${annsId}`);
    await vi.waitFor(async () => expect(await bob.words(bobsId)).toHaveLength(1));
  });

  it("is managed by one admin: strangers and members cannot, and the next member follows when the admin leaves", async () => {
    const { web, ann, bob, cyril, annsId, join } = await kitchen();
    const people = (dictionaryId: number) => `/api/dictionaries/${dictionaryId}/people`;
    const eve = await signIn(web, ["cs"]);
    // Not a friend; not her dictionary.
    expect((await ann.call("POST", people(annsId), { friendId: eve.userId })).status).toBe(404);
    expect((await eve.call("GET", people(annsId))).status).toBe(404);

    const bobsId = await join(bob);
    const cyrilsId = await join(cyril);
    expect((await bob.call<DictionaryPeople>("GET", people(bobsId))).body).toMatchObject({
      admin: false,
      people: [
        { id: ann.userId, role: "admin" },
        { id: bob.userId, role: "member" },
        { id: cyril.userId, role: "member" },
      ],
    });
    await befriend(bob, eve);
    expect((await bob.call("POST", people(bobsId), { friendId: eve.userId })).status).toBe(404);
    expect((await bob.call("DELETE", `${people(bobsId)}/${cyril.userId}`)).status).toBe(404);

    await ann.call("DELETE", `/api/dictionaries/${annsId}`);
    expect((await bob.call<DictionaryPeople>("GET", people(bobsId))).body.admin).toBe(true);
    expect((await bob.call("DELETE", `${people(bobsId)}/${cyril.userId}`)).status).toBe(200);

    // Cyril keeps the dictionary as an ordinary one: new words no longer come.
    await bob.put(await bob.save("talíř", "тарелка"), bobsId);
    expect((await cyril.call<DictionaryPeople>("GET", people(cyrilsId))).body).toEqual({ admin: true, people: [] });
    expect(originals(await cyril.words(cyrilsId))).toEqual(["hrnec"]);
  });

  it("asks before anybody joins, and a declined invitation is gone", async () => {
    const { ann, bob, annsId } = await kitchen();
    await ann.call("POST", `/api/dictionaries/${annsId}/people`, { friendId: bob.userId });
    expect((await bob.call("GET", "/api/me")).body).toMatchObject({ dictionaryInvites: 1 });
    const [invitation] = await bob.invitations();
    expect(invitation).toMatchObject({ name: "Kitchen", words: 1 });
    const answer = `/api/dictionary-invitations/${invitation?.sharedId}`;
    await bob.call("POST", answer, { accept: false });
    expect(await bob.invitations()).toEqual([]);
    expect((await bob.call("POST", answer, { accept: true })).status).toBe(404);
  });

  it("shows a friend the dictionaries they share, and the progress only of someone who chose to show it", async () => {
    const { ann, bob, cyril, annsId, join } = await kitchen();
    const card = (person: Person, friend: Person) => person.call<FriendCard>("GET", `/api/friends/${friend.userId}`);
    // Invited is not joined yet.
    await ann.call("POST", `/api/dictionaries/${annsId}/people`, { friendId: cyril.userId });
    expect((await card(ann, cyril)).body).toMatchObject({
      dictionaries: [{ id: annsId, joined: false }],
      progress: null,
    });

    const bobsId = await join(bob);
    expect((await card(ann, bob)).body.dictionaries).toMatchObject([{ id: annsId, name: "Kitchen", joined: true }]);
    expect((await card(bob, ann)).body).toMatchObject({ dictionaries: [{ id: bobsId }], progress: null });

    expect((await ann.call("PUT", "/api/profile/shows-progress", { shown: true })).status).toBe(200);
    expect((await ann.call("GET", "/api/me")).body).toMatchObject({ showsProgress: true });
    expect((await card(bob, ann)).body.progress).toMatchObject({ words: 1, mature: 0 });
    await ann.call("PUT", "/api/profile/shows-progress", { shown: false });
    expect((await card(bob, ann)).body.progress).toBeNull();

    // Bob and Cyril are not friends, and an ended friendship closes the card.
    await ann.call("PUT", "/api/profile/shows-progress", { shown: true });
    expect((await card(bob, cyril)).status).toBe(404);
    await bob.call("DELETE", `/api/friends/${ann.userId}`);
    expect((await card(bob, ann)).status).toBe(404);
  });
});
