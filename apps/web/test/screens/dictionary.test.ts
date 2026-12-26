/**
 * Spec — the dictionary as a learner works it: find words, page through them, filter, take a word out and back, put it in
 * another dictionary, open its card; make, rename and delete dictionaries, fill one, keep one together with friends.
 */
import { expect, it } from "vitest";
import { expectStory, Late, OFFLINE, openScreen, Refusal } from "./screen";

const word = (id: number) => ({
  id,
  original: `word ${id}`,
  sourceLang: "de",
  emoji: null,
  createdAt: "2026-12-01T10:00:00Z",
  etymology: null,
  etymologyEligible: true,
  speakLangs: ["de"],
  translations: [{ lang: "ru", text: `слово ${id}` }],
});
const main = { id: 1, name: "Main", icon: null, isDefault: true, count: 45 };
const travel = { id: 2, name: "Travel", icon: "✈️", isDefault: false, count: 2 };

/** Three pages of twenty words. */
function words(_: never, address: URL) {
  const page = Number(address.searchParams.get("page"));
  const dictionary = address.searchParams.get("dictionary") === "2" ? travel : main;
  return {
    items: [word(page * 10 + 1), word(page * 10 + 2)],
    audio: "ok",
    dictionary,
    page,
    pageSize: 20,
    total: 45,
  };
}
const answers = { "GET /dictionary": words, "GET /dictionaries": { items: [main, travel] } };
const open = (address = "/dictionary/", more = {}) =>
  openScreen("dictionary", address, { answers: { ...answers, ...more } });

it("opens, searches, sorts and turns pages", async () => {
  const screen = await open();
  await screen.type("web.dictionary.search", "Hu");
  await screen.type("web.dictionary.search", "Hun");
  await screen.wait(400);
  await screen.press("web.dictionary.sort");
  await screen.press("web.dictionary.next");
  await screen.press("web.dictionary.next");
  await screen.press("web.dictionary.previous");
  await screen.act("address", () => expect(window.location.search).toMatchInlineSnapshot(`"?q=Hun&sort=alpha&page=2"`));
  expectStory(screen);
});

it("opens as its address says and falls back when the address is out of date", async () => {
  const screen = await open("/dictionary/?q=a&sort=alpha&page=9&type=word&difficulty=hard&review=odd&dict=2");
  expectStory(screen);
  const gone = await open("/dictionary/?dict=7", {
    "GET /dictionary": (body: never, address: URL) =>
      address.searchParams.has("dictionary") ? new Refusal(404) : words(body, address),
  });
  expectStory(gone);
});

it("keeps the answer to the last question, whichever comes last", async () => {
  const late = new Late();
  const screen = await open();
  screen.answer({ "GET /dictionary": late });
  await screen.type("web.dictionary.search", "a");
  await screen.wait(400);
  screen.answer({ "GET /dictionary": words });
  await screen.type("web.dictionary.search", "ab");
  await screen.wait(400);
  const old = { items: [word(99)], audio: "ok", dictionary: main, page: 1, pageSize: 20, total: 1 };
  await screen.act("the first answer comes", () => late.give(old));
  expectStory(screen);
});

it("leaves one page when the word that filled the second is gone", async () => {
  const screen = await open("/dictionary/", {
    "GET /dictionary": { ...(words(undefined as never, new URL("https://x/?page=1")) as object), total: 21 },
  });
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionary.remove");
  await screen.wait(7000);
  expectStory(screen);
});

it("filters", async () => {
  const screen = await open("/dictionary/?page=2");
  await screen.press("web.dictionary.filters");
  await screen.press("web.dictionary.typeWord");
  await screen.press("web.dictionary.difficulty.hard");
  await screen.press("web.dictionary.reviewDue");
  await screen.press("web.dictionary.removeFilter(filter=web.dictionary.typeWord)");
  await screen.press("web.dictionary.filtersActive");
  await screen.press("web.dictionary.filterReset");
  expectStory(screen);
});

it("shows what is empty, waiting and failed", async () => {
  const none = (total = 0) => ({ items: [], audio: "ok", dictionary: travel, page: 1, pageSize: 20, total });
  const late = new Late();
  const screen = await open("/dictionary/?dict=2", { "GET /dictionary": late, "GET /dictionaries": OFFLINE });
  await screen.act("the answer comes", () => late.give(none()));
  screen.answer({ "GET /dictionary": new Refusal(500) });
  await screen.press("web.dictionary.sort");
  expectStory(screen);
  const filtered = await open("/dictionary/?dict=2&type=word", { "GET /dictionary": none() });
  await filtered.press("web.dictionary.filterReset", 0);
  await filtered.press("web.dictionaries.addWords");
  expectStory(filtered);
});

it("takes a word out, brings it back, and lets it go when the time is up", async () => {
  const screen = await open();
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionary.remove");
  await screen.wait(3000);
  await screen.press("web.dictionary.undo");
  await screen.wait(7000);
  await screen.press("web.dictionary.more", 1);
  await screen.press("web.dictionary.remove");
  await screen.wait(7000);
  screen.answer({ "DELETE /dictionary/11": new Refusal(500) });
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionary.remove");
  screen.answer({ "DELETE /dictionary/11": null, "POST /dictionary/11/restore": OFFLINE });
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionary.remove");
  await screen.press("web.dictionary.undo");
  await screen.wait(7000);
  expectStory(screen);
});

it("copies, shares, and puts a word in another dictionary", async () => {
  const screen = await open("/dictionary/", {
    "POST /dictionary/11/dictionaries": { ...travel, count: 3, full: true },
    "POST /dictionary/12/dictionaries": { ...travel, count: 4, full: false },
  });
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionary.copy");
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionaries.toOther");
  await screen.press("web.dictionaries.addTo(name=Travel)");
  await screen.wait(3000);
  await screen.press("web.dictionary.more", 1);
  await screen.press("web.dictionaries.toOther");
  await screen.press("web.dictionaries.moveTo(name=Travel)");
  screen.answer({ "POST /dictionary/11/dictionaries": new Refusal(500) });
  await screen.press("web.dictionary.more");
  await screen.press("web.dictionaries.toOther");
  await screen.press("web.dictionaries.addTo(name=Travel)");
  await screen.press("web.dictionary.more");
  await screen.press("web.friends.share");
  expectStory(screen);
});

it("opens a word's card", async () => {
  const screen = await open("/dictionary/?difficulty=hard", {
    "GET /dictionary/11": new Refusal(500),
    "GET /dictionary/12": {
      ...word(12),
      translations: [],
      details: [],
      difficulty: "normal",
      sourceUsage: null,
      nativeMeaning: "m",
    },
  });
  await screen.press("web.dictionary.open");
  screen.answer({
    "GET /dictionary/11": { ...word(11), details: [], difficulty: "hard", sourceUsage: null, nativeMeaning: null },
    "PUT /dictionary/11/difficulty": new Refusal(500),
  });
  await screen.press("web.common.retry");
  await screen.press("web.dictionary.moreOftenOn");
  screen.answer({ "PUT /dictionary/11/difficulty": null });
  await screen.press("web.dictionary.moreOftenOn");
  await screen.key("Escape");
  await screen.wait(500);
  await screen.press("web.dictionary.open", 1);
  expectStory(screen);
});

it("makes, renames and deletes dictionaries", async () => {
  const screen = await open("/dictionary/", {
    "POST /dictionaries": new Refusal(400, { code: "invalid_name" }),
    "PATCH /dictionaries/2": { ...travel, name: "Trip" },
    "PATCH /dictionaries/2/icon": { ...travel, name: "Trip", icon: null },
  });
  await screen.press("web.dictionaries.label");
  await screen.press("web.dictionaries.create");
  await screen.type("web.dictionaries.name", " ");
  await screen.type("web.dictionaries.name", "Travel");
  await screen.press("web.dictionaries.save");
  screen.answer({ "POST /dictionaries": travel });
  await screen.press("web.dictionaries.save");
  await screen.press("web.dictionaries.label");
  await screen.press("web.dictionaries.rename");
  await screen.type("web.dictionaries.name", "Trip");
  await screen.press("web.dictionaries.save");
  await screen.press("web.dictionaries.label");
  await screen.press("web.dictionaries.rename");
  await screen.press("web.dictionaries.save");
  screen.answer({ "DELETE /dictionaries/2": new Refusal(500) });
  await screen.press("web.dictionaries.label");
  await screen.press("web.dictionaries.delete");
  await screen.press("web.dictionaries.delete");
  screen.answer({ "DELETE /dictionaries/2": null });
  await screen.press("web.dictionaries.delete");
  await screen.press("web.dictionaries.label");
  await screen.press("Travel");
  expectStory(screen);
});

it("fills a dictionary from the others", async () => {
  const other = { id: 3, name: "Work", icon: null, isDefault: false, count: 1 };
  const screen = await open("/dictionary/?dict=2", {
    "GET /dictionaries": { items: [main, travel, other] },
    "POST /dictionaries/2/entries": new Refusal(500),
  });
  await screen.press("web.dictionaries.label");
  await screen.press("web.dictionaries.addWords");
  await screen.press("word 11");
  await screen.press("web.translate.showMore");
  await screen.press("word 22");
  await screen.press("word 11");
  await screen.press("word 11");
  await screen.type("web.dictionary.search", "Hu");
  await screen.wait(400);
  await screen.press("web.dictionaries.addCount(n=2)");
  screen.answer({ "POST /dictionaries/2/entries": { added: 1, full: true }, "GET /dictionary": new Refusal(500) });
  await screen.type("web.dictionary.search", "");
  await screen.wait(400);
  screen.answer({ "GET /dictionary": words });
  await screen.press("web.common.retry");
  await screen.press("web.dictionaries.addCount(n=2)");
  expectStory(screen);
});

it("keeps a dictionary together with friends", async () => {
  const person = (id: number, role: string) => ({ id, role, nickname: `person ${id}`, monster: null });
  const screen = await open("/dictionary/?dict=2", {
    "GET /dictionaries/2/people": new Refusal(500),
    "POST /dictionaries/2/people": new Refusal(409, { code: "full" }),
  });
  await screen.press("web.dictionaries.label");
  await screen.press("web.shared.together");
  screen.answer({ "GET /dictionaries/2/people": { admin: true, people: [], team: null } });
  await screen.press("web.common.retry");
  await screen.press("web.shared.invite: Brave Crab");
  screen.answer({
    "POST /dictionaries/2/people": {
      admin: true,
      people: [person(20, "admin"), person(3, "invited")],
      team: { days: 6 },
    },
    "DELETE /dictionaries/2/people/3": { admin: true, people: [person(20, "admin"), person(21, "member")], team: null },
    "DELETE /dictionaries/2/people/21": { admin: true, people: [], team: null },
  });
  await screen.press("web.shared.invite: Brave Crab");
  await screen.press("web.shared.cancelInvite: person 3");
  await screen.press("web.shared.removePerson: person 21");
  await screen.press("web.dictionaries.cancel");
  await screen.press("web.shared.removePerson: person 21");
  await screen.press("web.shared.removePerson");
  await screen.key("Escape");
  await screen.wait(500);
  screen.answer({ "GET /dictionaries/2/people": new Late() });
  await screen.press("web.dictionaries.label");
  await screen.press("web.shared.together");
  expectStory(screen);
});

it("sends a word to a friend", async () => {
  const screen = await open("/dictionary/?sendTo=3", {
    "POST /friends/3/words": new Refusal(429, { code: "too_many_words" }),
  });
  await screen.press("web.friends.send: word 11");
  screen.answer({ "POST /friends/3/words": {} });
  await screen.press("web.friends.send: word 11");
  expectStory(screen);
  expectStory(await open("/dictionary/?sendTo=99"));
});
