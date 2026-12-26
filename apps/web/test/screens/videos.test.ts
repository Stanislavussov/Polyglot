/**
 * Spec — phrases from a video: picked by a link, from what is suggested, from the day's videos or from an author; asked
 * about, worked on in the background and opened with its phrases. One thing at a time, and Back leads to where it was picked.
 */
import { it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const listing = plain["GET /videos"];
const [video] = listing.videos;
const mine = (videos: object[], over = {}) => ({ ...listing, videos, totalPages: 1, ...over });
/** The browser answers a step back with an event, and not at once; the window of the tests has no history to go back in. */
const withBack = () =>
  void vi
    .spyOn(window.history, "back")
    .mockImplementation(() => void setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate")), 0));
const open = (answers: Answers = {}) =>
  openScreen("videos", "/learn/videos/", {
    answers: { "GET /videos": mine([video]), "POST /videos/7/cancel": {}, ...answers },
    before: withBack,
  });
const back = (screen: Screen) => screen.act("goes back", () => window.history.back());
const add = async (screen: Screen, link = " https://youtu.be/dQw4w9WgXcQ ") => {
  await screen.type("web.learn.videos.urlLabel", link);
  await screen.press("web.learn.videos.add");
};
const fresh = { ...video, id: 7, title: "Fresh video", status: "pending" };
const offered = { status: "pending", video: fresh, remaining: 2, limit: 5 };
const answerOf = (id: number, over = {}) => ({ ...plain["GET /videos/1"], video: { ...video, id, ...over } });

it("asks before it takes a video, waits for the phrases and shows them in place", async () => {
  const screen = await open({ "POST /videos": offered, "POST /videos/7/confirm": { status: "processing" } });
  await add(screen);
  await screen.press("web.learn.videos.cancel");
  await add(screen);
  screen.answer({
    "GET /videos": mine([{ ...fresh, status: "processing" }, video]),
    "GET /videos/7": answerOf(7, { status: "processing" }),
  });
  await screen.press("web.learn.videos.extract");
  await screen.wait(3000);
  screen.answer({ "GET /videos": mine([video]) });
  await screen.wait(3000);
  screen.answer({ "GET /videos/7": answerOf(7, { title: "Fresh video" }) });
  await screen.wait(3000);
  await screen.wait(6000);
  await back(screen);
  expectStory(screen);
});

it("lets a video be worked on while the learner has gone back to the list", async () => {
  const late = new Late();
  const screen = await open({ "POST /videos": offered, "POST /videos/7/confirm": late });
  await add(screen);
  await screen.press("web.learn.videos.extract");
  await back(screen);
  screen.answer({ "GET /videos": mine([{ ...fresh, status: "processing" }]) });
  await screen.act("the answer comes", () => late.give({ status: "processing" }));
  screen.answer({ "GET /videos": mine([fresh]), "GET /videos/7": answerOf(7, { status: "failed" }) });
  await screen.wait(3000);
  expectStory(screen);
});

it("opens a video, turns its pages and saves its phrases", async () => {
  const page = (_: unknown, address: URL) => ({ ...answerOf(1), page: Number(address.searchParams.get("page")) });
  const screen = await open({
    "GET /videos/1": page,
    "POST /videos/phrases/1/save": { saved: 1 },
    "POST /videos/phrases/3/save": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }),
    "POST /videos/1/save-all": { saved: 2 },
  });
  await screen.press("web.learn.videos.open");
  await screen.press("web.translate.save");
  await screen.press("web.translate.save");
  await screen.press("web.dictionary.next");
  await screen.press("web.learn.videos.saveAll");
  screen.answer({ "GET /videos/1": new Refusal(500) });
  await screen.press("web.dictionary.next");
  await screen.press("web.learn.videos.title.translate");
  await screen.press("web.learn.videos.title.hide");
  await screen.press("web.learn.videos.title.translate");
  await screen.press("web.learn.videos", 0);
  expectStory(screen);
});

it("goes on with one that is still being worked on, and tells of one that failed or has no phrases", async () => {
  const screen = await open({
    "GET /videos": mine([
      { ...video, id: 2, status: "processing", title: null, channel: null },
      { ...video, id: 3 },
    ]),
    "GET /videos/3": { ...answerOf(3), phrases: [], totalPhrases: 0, totalPages: 1 },
  });
  await screen.press("web.learn.videos.open");
  screen.answer({ "GET /videos/2": answerOf(2, { status: "failed" }), "GET /videos": mine([{ ...video, id: 3 }]) });
  await screen.wait(3000);
  await back(screen);
  await screen.press("web.learn.videos.open");
  expectStory(screen);
});

it("stops asking about a video that is stuck", async () => {
  const screen = await open({ "GET /videos": listing });
  await screen.act("ten minutes pass", () => vi.advanceTimersByTimeAsync(615_000));
  expectStory(screen);
});

it("finds a video by its author or by words, and leads back to what was found", async () => {
  const screen = await open({ "POST /videos": offered });
  await screen.press("web.learn.videos.section.creators");
  await screen.press("web.translate.showMore: web.learn.videos.creators.group.talk");
  await screen.press("Easy German", 1);
  await screen.press("web.learn.videos.creators.choose");
  await back(screen);
  await back(screen);
  const late = new Late();
  screen.answer({ "GET /videos/search": late });
  await screen.type("web.learn.videos.creators.searchLabel", " kochen ");
  await screen.press("web.learn.videos.creators.search");
  await back(screen);
  screen.answer({ "GET /videos/search": { videos: [] } });
  await screen.type("web.learn.videos.creators.searchLabel", "backen");
  await screen.press("web.learn.videos.creators.search");
  await screen.act("the answer to the first search comes", () => late.give(plain["GET /videos/search"]));
  await back(screen);
  screen.answer({ "GET /videos/search": new Refusal(502) });
  await screen.press("web.learn.videos.creators.search");
  expectStory(screen);
});

it("has the day's videos and the notes about authors chosen when nobody has yet, once a language", async () => {
  const [german] = listing.creators;
  const [day] = german.fresh;
  const bare = { ...german, fresh: null, groups: german.groups.slice(0, 2) };
  const late = new Late();
  const screen = await open({
    "GET /videos": mine([], { suggestions: [], creators: [bare, { ...bare, lang: "en" }] }),
    "GET /videos/fresh": late,
    "GET /videos/creators": { abouts: { life3: "Cooks at home" } },
  });
  await screen.act("the videos come", () =>
    late.give({ videos: [1, 2, 3, 4, 5].map((i) => ({ ...day, videoId: `day${i}`, title: `Today ${i}` })) }),
  );
  await screen.press("web.translate.showMore");
  await screen.press("web.learn.videos.section.creators");
  screen.answer({ "GET /videos/fresh": new Refusal(500), "GET /videos/creators": new Refusal(500) });
  await screen.press("Deutsch");
  await screen.key("Enter", "English");
  await screen.press("web.learn.videos.section.fresh");
  await screen.press("English");
  await screen.key("Enter", "Deutsch");
  expectStory(screen);
});

it("keeps a like at once and takes it back when it could not be kept", async () => {
  const screen = await open({ "GET /videos": mine([]) });
  await screen.press("web.learn.videos.like.button");
  screen.answer({ "PUT /videos/likes": new Refusal(500) });
  await screen.press("web.learn.videos.like.button");
  await screen.press("web.learn.videos.section.creators");
  await screen.press("web.learn.videos.like.button");
  expectStory(screen);
});

it("takes a channel the learner recommends", async () => {
  const screen = await open();
  await screen.press("web.learn.videos.section.creators");
  const recommend = async () => {
    await screen.type("web.learn.videos.recommend.label", " @easygerman ");
    await screen.press("web.learn.videos.recommend.button");
  };
  await recommend();
  screen.answer({ "POST /videos/channels": { status: "known", name: "Easy German" } });
  await recommend();
  for (const code of ["not_fit", "daily_limit", "something_new"]) {
    screen.answer({ "POST /videos/channels": new Refusal(400, { code }) });
    await recommend();
  }
  expectStory(screen);
});

it("takes a suggested video, and says why a link was not taken", async () => {
  const screen = await open({
    "GET /videos": mine([]),
    "POST /videos": { status: "existing", video },
    "POST /videos/title": new Refusal(500),
  });
  await screen.press("web.learn.videos.title.translate");
  await screen.press("web.learn.videos.creators.choose");
  await back(screen);
  for (const code of ["invalid_url", "video_limit", "already_processing", "something_new"]) {
    screen.answer({ "POST /videos": new Refusal(400, { code }) });
    await add(screen);
  }
  screen.answer({
    "POST /videos": new Refusal(429, { code: "limit", reason: "plan", resetAt: "2026-12-06T00:00:00Z" }),
  });
  await add(screen);
  expectStory(screen);
});

it("sells a plan to who has none for videos, but lets a suggested one be tried", async () => {
  const me = plain["GET /me"];
  const screen = await open({
    "GET /me": { ...me, access: { ...me.access, video: "locked" } },
    "GET /videos": mine([]),
    "POST /videos": new Refusal(403, { code: "video_limit" }),
  });
  await add(screen);
  await screen.key("Escape");
  await screen.press("web.learn.videos.creators.choose");
  expectStory(screen);
});

it("turns the pages of the list, and says when it cannot be read", async () => {
  const screen = await open({
    "GET /videos": (_: unknown, address: URL) =>
      mine([video], { page: Number(address.searchParams.get("page")), totalPages: 3 }),
  });
  await screen.press("web.dictionary.next");
  screen.answer({ "GET /videos": new Refusal(500) });
  await screen.press("web.dictionary.next");
  expectStory(screen);
  expectStory(await open({ "GET /videos": new Refusal(500) }));
});
