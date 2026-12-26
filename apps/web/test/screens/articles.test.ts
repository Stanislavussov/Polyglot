/** Spec — phrases from an article: a link is read, asked about, worked on in the background and opened with its phrases. */
import { it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const [article] = plain["GET /articles"].articles;
const list = (articles: object[], over = {}) => ({ articles, page: 1, totalPages: 1, ...over });
const open = (answers: Answers = {}) => openScreen("articles", "/learn/articles/", { answers });
const read = async (screen: Screen, link = " https://example.com/news ") => {
  await screen.type("web.learn.articles.urlLabel", link);
  await screen.press("web.learn.articles.read");
};
const fresh = { ...article, id: 7, title: "Fresh news", status: "pending" };
const offered = { status: "pending", article: fresh, excerpt: "It begins so." };

it("asks before it reads, waits for the phrases and opens them by itself", async () => {
  const screen = await open({
    "POST /articles": offered,
    "POST /articles/7/confirm": { status: "processing" },
    "GET /articles/7": { ...plain["GET /articles/1"], article: { ...fresh, status: "completed" } },
  });
  await read(screen);
  screen.answer({ "GET /articles": list([{ ...fresh, status: "processing" }, article]) });
  await screen.press("web.learn.articles.extract");
  await screen.wait(3000);
  screen.answer({ "GET /articles": list([{ ...fresh, status: "completed" }, article]) });
  await screen.wait(3000);
  await screen.wait(6000);
  expectStory(screen);
});

it("puts away what is not wanted, and goes on with what was left", async () => {
  const screen = await open({
    "POST /articles": offered,
    "POST /articles/7/cancel": {},
    "GET /articles": list([fresh, article]),
  });
  await read(screen);
  await screen.press("web.learn.videos.cancel");
  await screen.press("web.learn.resume");
  screen.answer({ "POST /articles/7/confirm": new Refusal(409, { code: "already_processing" }) });
  await screen.press("web.learn.articles.extract");
  expectStory(screen);
});

it("opens one that was read before, turns its pages and saves its phrases", async () => {
  const page = (_: unknown, address: URL) => ({
    ...plain["GET /articles/1"],
    page: Number(address.searchParams.get("page")),
    totalPages: 2,
  });
  const screen = await open({
    "POST /articles": { status: "existing", article },
    "GET /articles/1": page,
    "POST /articles/phrases/1/save": { saved: 1 },
    "POST /articles/phrases/3/save": new Refusal(500),
    "POST /articles/1/save-all": { saved: 2 },
  });
  await read(screen);
  await screen.press("web.translate.save");
  await screen.press("web.translate.save");
  await screen.press("web.dictionary.next");
  await screen.press("web.learn.videos.saveAll");
  await screen.press("web.dictionary.previous");
  screen.answer({ "POST /articles/1/save-all": new Refusal(500) });
  await screen.press("web.learn.videos.saveAll");
  expectStory(screen);
});

it("says why a link was not read", async () => {
  const screen = await open({ "POST /articles": new Refusal(400, { code: "invalid_url" }) });
  await read(screen, "https://nowhere");
  for (const code of ["fetch_failed", "not_an_article", "something_new"]) {
    screen.answer({ "POST /articles": new Refusal(400, { code }) });
    await screen.press("web.learn.articles.read");
  }
  screen.answer({
    "POST /articles": new Refusal(429, { code: "limit", reason: "plan", resetAt: "2026-12-06T00:00:00Z" }),
  });
  await screen.press("web.learn.articles.read");
  screen.answer({ "POST /articles": { status: "existing", article }, "GET /articles/1": new Refusal(404) });
  await screen.press("web.learn.articles.read");
  expectStory(screen);
});

it("tells of an article that could not be read, and stops asking about one that is stuck", async () => {
  const screen = await open({
    "POST /articles": offered,
    "POST /articles/7/confirm": { status: "processing" },
    "GET /articles": list([{ ...fresh, status: "processing" }]),
  });
  await read(screen);
  await screen.press("web.learn.articles.extract");
  screen.answer({ "GET /articles": new Refusal(502) });
  await screen.wait(3000);
  screen.answer({ "GET /articles": list([{ ...fresh, status: "failed" }]) });
  await screen.wait(3000);
  const stuck = await open({ "GET /articles": list([{ ...fresh, status: "processing" }]) });
  await stuck.act("ten minutes pass", () => vi.advanceTimersByTimeAsync(615_000));
  // The hundreds of questions of the wait are one line each: their number is what matters.
  expectStory(screen);
  expectStory(stuck);
});

it("turns the pages of the list, and says when it cannot be read", async () => {
  const late = new Late();
  const screen = await open({ "GET /articles": late });
  screen.answer({
    "GET /articles": (_: unknown, address: URL) =>
      list([{ ...article, title: `On page ${address.searchParams.get("page")}` }], {
        page: Number(address.searchParams.get("page")),
        totalPages: 3,
      }),
  });
  await screen.act("the list comes", () => late.give(list([article], { totalPages: 3 })));
  await screen.press("web.dictionary.next");
  screen.answer({ "GET /articles": new Refusal(500) });
  await screen.press("web.dictionary.next");
  expectStory(screen);
  expectStory(await open({ "GET /articles": new Refusal(500) }));
  expectStory(await open({ "GET /articles": list([]) }));
});
