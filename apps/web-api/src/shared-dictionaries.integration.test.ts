/** Shared dictionaries on the web: invite, join, everybody adds, the admin manages; real routes, real database. */
import { getDb, getLang, momentumRepository, userRepository, vocabularyRepository } from "@polyglot/adapter-db";
import {
  DEFAULT_MOTIVATION_CONFIG,
  type DictionaryInvitation,
  type DictionaryPeople,
  type FriendCard,
  type RewardId,
} from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { callbackQueryUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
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
    telegramId,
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
    webAppOrigin: "https://learn.example.com",
    ai: deterministicTranslateAi(),
    settings: { getMotivationConfig: async () => ({ ...DEFAULT_MOTIVATION_CONFIG, enabled: true }) },
  });
  const [ann, bob, cyril] = [await signIn(web, ["cs"]), await signIn(web, ["de"]), await signIn(web, ["cs"])];
  await befriend(ann, bob);
  await befriend(ann, cyril);
  const annsId = await ann.createDictionary("Kitchen");
  /** As if this member had added a word on each of the days before today. */
  const daysBefore = async (person: Person, dictionaryId: number, count: number) => {
    for (let ago = 1; ago <= count; ago++) {
      const day = new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
      await getDb().$client`
        insert into shared_dictionary_additions (shared_id, user_id, original, source_lang, day)
        select shared_id, ${person.userId}, ${`${person.userId}-${ago}`}, 'cs', ${day}
        from shared_dictionary_people where dictionary_id = ${dictionaryId}`;
    }
  };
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
  return { web, ann, bob, cyril, annsId, join, daysBefore };
}

describe("shared dictionaries", () => {
  it("makes a new one for a friend in one step, and keeps nothing when the friend cannot be invited", async () => {
    const { web, ann, bob, cyril } = await kitchen();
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

    const stamp = () => web.services.friendNews.stampOf(ann.userId);
    const before = stamp();
    await bob.call("POST", `/api/dictionary-invitations/${invitation?.sharedId}`, { accept: true });
    expect(stamp()).not.toBe(before);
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
    expect((await cyril.call<DictionaryPeople>("GET", people(cyrilsId))).body).toEqual({
      admin: true,
      people: [],
      team: null,
    });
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

describe("what a friend did lately", () => {
  it("counts today, the week and the month, and shows them only to friends who may see the progress", async () => {
    const { ann, bob } = await kitchen();
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
    const did = (kind: "review" | "mature", days: number) =>
      momentumRepository.recordEvent({
        userId: ann.userId,
        kind,
        weight: 0,
        occurredAt: daysAgo(days),
        dedupeKey: `${kind}:1:${days}`,
      });
    for (const days of [0, 3, 20, 40]) await did("review", days);
    await did("mature", 20);
    // "hrnec" was added today; these two went in without the journal, as a ready-made set does.
    const [recent, old] = [await ann.save("nůž", "нож"), await ann.save("lžíce", "ложка")];
    await getDb().$client`update vocabulary_entries set created_at = ${daysAgo(3).toISOString()} where id = ${recent}`;
    await getDb().$client`update vocabulary_entries set created_at = ${daysAgo(40).toISOString()} where id = ${old}`;

    const progress = async () => (await bob.call<FriendCard>("GET", `/api/friends/${ann.userId}`)).body.progress;
    expect(await progress()).toBeNull();
    await ann.call("PUT", "/api/profile/shows-progress", { shown: true });
    expect((await progress())?.achievements).toEqual({
      day: { added: 1, reviews: 1, matured: 0 },
      week: { added: 2, reviews: 2, matured: 0 },
      month: { added: 2, reviews: 3, matured: 1 },
    });

    // A word taken out is not an achievement any more.
    await ann.call("DELETE", `/api/dictionary/${recent}`);
    expect((await progress())?.achievements.week.added).toBe(1);
  });
});

interface Rewards {
  days: number;
  addedToday: boolean;
  earned: RewardId[];
}
const rewardsOf = async (person: Person) => (await person.call<Rewards>("GET", "/api/rewards")).body;
const newRewards = async (person: Person) =>
  (await person.call<{ newRewards: RewardId[] }>("GET", "/api/friends/counts")).body.newRewards;

describe("rewards for words day after day", () => {
  it("counts a day once a friend is in, and not for a word taken out the same day", async () => {
    const { ann, cyril, annsId, join } = await kitchen();
    const cyrilsId = await join(cyril);
    // "hrnec" was there before Cyril.
    expect(await rewardsOf(ann)).toEqual({ days: 0, addedToday: false, earned: [] });

    const knife = await ann.save("nůž", "нож");
    await ann.put(knife, annsId);
    expect(await rewardsOf(ann)).toMatchObject({ days: 1, addedToday: true });
    // Cyril received it; adding is what counts.
    await vi.waitFor(async () => expect(await cyril.words(cyrilsId)).toHaveLength(2));
    expect(await rewardsOf(cyril)).toMatchObject({ days: 0 });

    await ann.call("DELETE", `/api/dictionary/${knife}?dictionary=${annsId}`);
    expect(await rewardsOf(ann)).toMatchObject({ days: 0, addedToday: false });
    await ann.call("POST", `/api/dictionary/${knife}/restore?dictionary=${annsId}`);
    expect(await rewardsOf(ann)).toMatchObject({ days: 1, addedToday: true });
  });

  it("gives the first reward on the fifth day, tells about it once, and shows it to friends who may see the progress", async () => {
    const { ann, bob, annsId, join, daysBefore } = await kitchen();
    await join(bob);
    await daysBefore(ann, annsId, 4);
    expect((await rewardsOf(ann)).earned).toEqual([]);

    await ann.put(await ann.save("nůž", "нож"), annsId);
    expect(await rewardsOf(ann)).toEqual({ days: 5, addedToday: true, earned: ["fox"] });
    expect(await newRewards(ann)).toEqual(["fox"]);
    await ann.call("POST", "/api/rewards/seen");
    expect(await newRewards(ann)).toEqual([]);

    const seenByBob = async () => (await bob.call<FriendCard>("GET", `/api/friends/${ann.userId}`)).body.progress;
    expect(await seenByBob()).toBeNull();
    await ann.call("PUT", "/api/profile/shows-progress", { shown: true });
    expect(await seenByBob()).toMatchObject({ rewards: ["fox"] });
    // Bob, who has added nothing, holds the team back.
    expect((await ann.call<object>("GET", `/api/dictionaries/${annsId}/people`)).body).toMatchObject({
      team: { days: 0 },
    });
  });

  it("gives everyone a medal and the dictionary a cover when the last member completes the days", async () => {
    const { web, ann, bob, annsId, join, daysBefore } = await kitchen();
    const cover = async (person: Person, dictionaryId: number) =>
      (
        await person.call<{ cover: { teamDays: number; sharedId: number; people: object[] } | null }>(
          "GET",
          `/api/dictionary?dictionary=${dictionaryId}`,
        )
      ).body.cover;
    expect(await cover(ann, annsId)).toBeNull();
    const bobsId = await join(bob);
    await daysBefore(ann, annsId, 4);
    await daysBefore(bob, bobsId, 4);
    await ann.put(await ann.save("nůž", "нож"), annsId);
    // The plain one a team starts with.
    expect(await cover(ann, annsId)).toMatchObject({ teamDays: 0, people: [{}, {}] });

    const stamp = () => web.services.friendNews.stampOf(ann.userId);
    const before = stamp();
    await bob.put(await bob.save("talíř", "тарелка"), bobsId);
    expect((await rewardsOf(ann)).earned).toEqual(["fox", "team_squad"]);
    expect((await rewardsOf(bob)).earned.sort()).toEqual(["fox", "team_squad"]);
    // Ann's open page hears of it though she did nothing.
    expect(stamp()).not.toBe(before);
    const earned = await cover(ann, annsId);
    expect(earned).toMatchObject({ teamDays: 5, people: [{}, {}] });
    // The same place of the day for both.
    expect(await cover(bob, bobsId)).toMatchObject({ teamDays: 5, sharedId: earned?.sharedId, people: [{}, {}] });
  });

  it("tells on the cover whose page each member can open: their own, a friend's, not a stranger's", async () => {
    const { ann, bob, cyril, annsId, join } = await kitchen();
    const bobsId = await join(bob);
    await join(cyril);
    const seen = async (person: Person, dictionaryId: number) => {
      const page = await person.call<{ cover: { people: { id: number; relation: string }[] } }>(
        "GET",
        `/api/dictionary?dictionary=${dictionaryId}`,
      );
      return page.body.cover.people.map(({ id, relation }) => [id, relation]);
    };
    expect(await seen(ann, annsId)).toEqual([
      [ann.userId, "me"],
      [bob.userId, "friend"],
      [cyril.userId, "friend"],
    ]);
    // Bob and Cyril know each other through Ann only.
    expect(await seen(bob, bobsId)).toEqual([
      [ann.userId, "friend"],
      [bob.userId, "me"],
      [cyril.userId, "member"],
    ]);
  });

  it("needs four of a bigger team, and rewards the fifth once they have kept the days too", async () => {
    const { web, ann, bob, cyril, annsId, join, daysBefore } = await kitchen();
    const friends = [bob, cyril, await signIn(web, ["cs"]), await signIn(web, ["cs"])];
    const members = [];
    for (const person of friends) {
      if (person !== bob && person !== cyril) await befriend(ann, person);
      members.push({ person, dictionaryId: await join(person) });
    }
    const late = members.pop();
    if (!late) throw new Error("no fifth member");
    for (const { person, dictionaryId } of members) await daysBefore(person, dictionaryId, 5);
    await daysBefore(ann, annsId, 4);
    await ann.put(await ann.save("nůž", "нож"), annsId);

    for (const { person } of members) expect((await rewardsOf(person)).earned).toContain("team_squad");
    expect((await rewardsOf(ann)).earned).toContain("team_squad");
    expect((await rewardsOf(late.person)).earned).toEqual([]);
    const page = await late.person.call<object>("GET", `/api/dictionary?dictionary=${late.dictionaryId}`);
    expect(page.body).toMatchObject({ cover: { teamDays: 5 } });

    await daysBefore(late.person, late.dictionaryId, 4);
    await late.person.put(await late.person.save("talíř", "тарелка"), late.dictionaryId);
    expect((await rewardsOf(late.person)).earned.sort()).toEqual(["fox", "team_squad"]);
  });

  it("counts a word added in the bot, and the bot says what it earned", async () => {
    const { web, ann, bob, annsId, join, daysBefore } = await kitchen();
    await join(bob);
    await daysBefore(ann, annsId, 4);
    const main = (
      await ann.call<{ items: { id: number; isDefault: boolean }[] }>("GET", "/api/dictionaries")
    ).body.items.find(({ isDefault }) => isDefault);
    const entryId = await ann.save("nůž", "нож");
    web.bot.reset();
    await web.bot.dispatch(
      callbackQueryUpdate({
        chatId: ann.telegramId,
        fromId: ann.telegramId,
        messageId: 1,
        data: `dict:add:${main?.id}:${entryId}:${annsId}:1`,
      }),
    );
    const told = web.bot.sent.find(({ payload }) => payload.text === "🎁 New reward: Fox");
    expect(JSON.stringify(told?.payload.reply_markup)).toContain("https://learn.example.com/progress/");
    expect((await rewardsOf(ann)).earned).toEqual(["fox"]);
  });
});
