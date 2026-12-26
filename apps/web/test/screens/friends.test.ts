/**
 * Spec — friends: ask someone by nickname or by a link, answer, part; look at a friend, start a dictionary together; read
 * the words sent, react, save them; share a word from anywhere.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { expectStory, Late, OFFLINE, openScreen, Refusal } from "./screen";

const monster = {
  body: "ghost",
  ears: "bunny",
  color: "violet",
  eyes: "uneven",
  brows: "raised",
  nose: "dog",
  mouth: "fang",
  mark: "freckles",
  hair: "mohawk",
  hairColor: "mint",
  glasses: "round",
  earrings: "drops",
};
const person = (id: number, state: string, nickname = `Friend ${id}`, more = {}) => ({
  id,
  state,
  nickname,
  monster,
  newWords: 0,
  newReactions: 0,
  ...more,
});
const friend = person(3, "friend");
const sent = (id: number, more = {}) => ({
  id,
  mine: false,
  original: `Wort ${id}`,
  sourceLang: "de",
  emoji: null,
  meanings: [{ lang: "ru", text: `слово ${id}` }],
  reaction: null,
  saved: false,
  createdAt: `2026-12-0${1 + (id % 4)}T10:00:00Z`,
  ...more,
});
const invitation = (sharedId: number, admin = "Friend 3") => ({
  sharedId,
  name: `Shared ${sharedId}`,
  icon: null,
  words: 12,
  admin: { nickname: admin, monster },
});

it("asks by nickname, answers and parts", async () => {
  const people = [
    person(2, "incoming"),
    friend,
    person(4, "friend", "Friend 4", { newWords: 2 }),
    person(5, "outgoing"),
  ];
  const screen = await openScreen("friends", "/friends/", {
    answers: {
      "GET /friends": { items: people },
      "GET /dictionary-invitations": { items: [] },
      "POST /friends": { outcome: "unknown", items: people },
    },
  });
  await screen.type("web.friends.nickname", " Nobody ");
  await screen.press("web.friends.add");
  screen.answer({ "POST /friends": { outcome: "asked", items: [...people, person(6, "outgoing")] } });
  await screen.type("web.friends.nickname", "Somebody");
  await screen.press("web.friends.add");
  screen.answer({ "POST /friends": OFFLINE });
  await screen.type("web.friends.nickname", "Else");
  await screen.press("web.friends.add");
  expectStory(screen);
});

it("accepts, declines, removes and takes back", async () => {
  const all = [person(2, "incoming"), friend, person(5, "outgoing"), person(7, "incoming")];
  const without = (...ids: number[]) => ({ items: all.filter(({ id }) => !ids.includes(id)) });
  const screen = await openScreen("friends", "/friends/", {
    answers: {
      "GET /friends": { items: all },
      "GET /dictionary-invitations": OFFLINE,
      "POST /friends/2/answer": new Refusal(500),
      "POST /friends/7/answer": without(7),
      "DELETE /friends/3": without(7, 3),
      "DELETE /friends/5": without(7, 3, 5),
    },
  });
  await screen.press("web.friends.decline: Friend 7");
  await screen.press("web.friends.accept: Friend 2");
  await screen.wait(3000);
  const accepted = { items: [person(2, "friend"), friend, person(5, "outgoing")] };
  screen.answer({ "POST /friends/2/answer": accepted });
  await screen.press("web.friends.accept: Friend 2");
  await screen.press("web.friends.cancel: Friend 5");
  expectStory(screen);
  const parting = await openScreen("friends", "/friends/", {
    answers: { "GET /friends": { items: [friend] }, "DELETE /friends/3": { items: [] } },
  });
  await parting.press("web.dictionary.more");
  await parting.press("web.friends.remove");
  expectStory(parting);
});

it("answers invitations to dictionaries", async () => {
  const screen = await openScreen("friends", "/friends/", {
    answers: {
      "GET /dictionary-invitations": { items: [1, 2, 3, 4].map((id) => invitation(id)) },
      "POST /dictionary-invitations/1": { dictionaryId: 9 },
      "POST /dictionary-invitations/2": { dictionaryId: null },
      "POST /dictionary-invitations/3": new Refusal(409),
      "POST /dictionary-invitations/4": new Refusal(404),
    },
  });
  await screen.press("web.shared.join");
  await screen.press("web.friends.decline", 0);
  await screen.press("web.shared.join", 0);
  await screen.press("web.shared.join", 1);
  expectStory(screen);
});

it("counts one invitation less once it is answered", async () => {
  const screen = await openScreen("friends", "/friends/", {
    whole: true,
    answers: { "POST /dictionary-invitations/1": { dictionaryId: null } },
  });
  await screen.press("web.friends.decline");
  expectStory(screen);
});

it("shows how the learner is doing only if they wish, and hands out a link", async () => {
  const screen = await openScreen("friends", "/friends/", { answers: { "GET /friends": { items: [] } } });
  await screen.press("web.friends.showProgress");
  await screen.press("web.friends.invite");
  await screen.press("web.friends.copyLink");
  await screen.key("Escape");
  await screen.wait(500);
  screen.answer({ "POST /friends/invite": OFFLINE });
  await screen.press("web.friends.invite");
  expectStory(screen);
});

it("waits, fails and is asked again", async () => {
  const late = new Late();
  const screen = await openScreen("friends", "/friends/", { answers: { "GET /friends": late } });
  await screen.act("no network", () => late.give(OFFLINE));
  expectStory(screen);
  const failed = await openScreen("friends", "/friends/", { answers: { "GET /friends": new Refusal(500) } });
  failed.answer({ "GET /friends": { items: [] } });
  await failed.press("web.common.retry");
  expectStory(failed);
});

it("opens a friend's link", async () => {
  const inviter = { nickname: "Friend 3", monster };
  const word = { original: "Burg", sourceLang: "de", emoji: null, meanings: [{ lang: "ru", text: "замок" }] };
  const open = (token: string, answer: unknown) =>
    openScreen("friends", `/friends/?invite=${token}`, {
      answers: { "GET /friends": { items: [] }, "POST /friends/invite/open": answer },
    });
  const plain = await open("abc", new Refusal(500));
  plain.answer({ "POST /friends/invite/open": { status: "open", inviter, word: null } });
  if (plain.has("web.common.retry")) await plain.press("web.common.retry");
  plain.answer({
    "POST /friends/invite/accept": { status: "friends", inviter, word: null, friendId: 3 },
    "GET /friends": { items: [friend] },
  });
  if (plain.has("web.friends.join")) await plain.press("web.friends.join");
  expectStory(plain);
  const withWord = await open("w.abc", { status: "open", inviter, word });
  withWord.answer({ "POST /friends/invite/accept": { status: "friends", inviter, word, friendId: 3 } });
  if (withWord.has("web.friends.takeWord")) await withWord.press("web.friends.takeWord");
  expectStory(withWord);
  expectStory(await open("abc", { status: "own", inviter, word: null }));
  expectStory(await open("abc", { status: "expired" }));
});

it("looks at a friend and starts a dictionary together", async () => {
  const card = (dictionaries: unknown[]) => ({
    dictionaries,
    progress: { words: 120, mature: 30, activeDays: 5, rewards: [] },
  });
  const screen = await openScreen("friend", "/friends/profile/?with=3", {
    answers: {
      "GET /friends/3": card([]),
      "GET /friends/3/words": { friend, words: [4, 3, 2, 1].map((id) => sent(id, { mine: id === 3 })), more: false },
      "GET /dictionary-invitations": { items: [invitation(1), invitation(2, "Someone else")] },
      "POST /friends/3/dictionaries": new Refusal(400, { code: "invalid_name" }),
    },
  });
  await screen.press("web.shared.create");
  await screen.type("web.dictionaries.name", "Ours");
  await screen.press("web.shared.createAction");
  screen.answer({ "POST /friends/3/dictionaries": new Refusal(409, { code: "too_many" }) });
  await screen.key("Escape");
  await screen.wait(500);
  await screen.press("web.shared.create");
  await screen.type("web.dictionaries.name", "Ours again");
  await screen.press("web.shared.createAction");
  screen.answer({
    "POST /friends/3/dictionaries": { id: 8 },
    "GET /friends/3": card([{ id: 8, name: "Ours again", icon: null, joined: false }]),
  });
  await screen.press("web.shared.createAction");
  await screen.wait(3000);
  await screen.press("web.dictionary.more");
  await screen.press("web.shared.create");
  expectStory(screen);
});

it("says when a friend is gone or the network is", async () => {
  expectStory(
    await openScreen("friend", "/friends/profile/?with=9", { answers: { "GET /friends/9": new Refusal(404) } }),
  );
  const failed = await openScreen("friend", "/friends/profile/?with=3", { answers: { "GET /friends/3": OFFLINE } });
  failed.answer({ "GET /friends/3": { dictionaries: [], progress: null } });
  await failed.press("web.common.retry");
  expectStory(failed);
  expectStory(
    await openScreen("words", "/friends/words/?with=9", { answers: { "GET /friends/9/words": new Refusal(404) } }),
  );
});

it("reads the words of two friends, reacts and saves", async () => {
  const screen = await openScreen("words", "/friends/words/?with=3&word=11", {
    answers: {
      "GET /me": { ...fixtures(false, "en")["GET /me"], profile: { nickname: "Me", monster } },
      "GET /friends/3/words": (_: never, address: URL) =>
        address.searchParams.has("before")
          ? { friend, words: [sent(9), sent(8, { mine: true })], more: false }
          : {
              friend,
              words: [sent(12, { mine: true, reaction: "👍" }), sent(11), sent(10, { saved: true })],
              more: true,
            },
      "POST /friends/3/words/11/save": new Refusal(500),
    },
  });
  await screen.press("web.friends.earlier");
  await screen.press("web.translate.save", 1);
  screen.answer({ "POST /friends/3/words/11/save": { entryId: 5 }, "PATCH /friends/3/words/11": OFFLINE });
  await screen.press("web.translate.save", 1);
  await screen.press("web.friends.react", 2);
  await screen.press("👍");
  await screen.wait(3000);
  screen.answer({ "PATCH /friends/3/words/11": null });
  await screen.press("web.friends.react", 2);
  await screen.press("❤️");
  expectStory(screen);
});

it("shares a word from the dictionary", async () => {
  const share = async (answers: object) => {
    const screen = await openScreen("dictionary", "/dictionary/", { answers: answers as Record<string, unknown> });
    await screen.press("web.dictionary.more");
    await screen.press("web.friends.share");
    return screen;
  };
  const screen = await share({
    "GET /friends": { items: [friend, person(4, "friend"), person(5, "outgoing")] },
    "POST /friends/3/words": {},
    "POST /friends/4/words": new Refusal(429, { code: "too_many_words" }),
  });
  await screen.press("web.friends.send: Friend 3");
  await screen.press("web.friends.sent: Friend 3");
  await screen.press("web.friends.send: Friend 4");
  await screen.press("web.friends.byLink");
  await screen.press("web.friends.copyLink");
  await screen.key("Escape");
  await screen.wait(500);
  await screen.press("web.dictionary.more", 1);
  await screen.press("web.friends.share");
  await screen.key("Escape");
  await screen.wait(500);
  screen.answer({ "GET /friends": OFFLINE });
  await screen.press("web.dictionary.more", 1);
  await screen.press("web.friends.share");
  expectStory(screen);
  expectStory(await share({ "GET /friends": { items: [] } }));
  expectStory(await share({ "GET /friends": { items: [] }, "POST /friends/invite/word": new Refusal(500) }));
});
