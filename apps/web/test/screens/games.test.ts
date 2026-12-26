/**
 * Spec — the word games as a learner plays them: Feed the monster, Word snake, Explain it to the monster and the list of
 * games. The rules of each are tested in `packages/core` and `client/`; here is what is seen, sent and kept.
 */
import { createSnakeSession } from "@polyglot/core/word-snake";
import { expect, it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, OFFLINE, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const saves = { "DELETE /dictionary/900": {}, "POST /dictionary/900/restore": {} };
const spoken = {
  "GET /games/snake/starters/audio": () => new Blob(["word"]),
  ...Object.fromEntries([1, 3, 4].map((id) => [`GET /dictionary/${id}/audio/de`, () => new Blob(["word"])])),
};
const played = Object.fromEntries(
  ["feed", "snake"].flatMap((game) => [
    [`POST /games/${game}/starters/played`, null],
    ...[1, 3, 4].map((id) => [`POST /games/${game}/words/${id}`, null]),
  ]),
);
const open = (page: string, answers: Answers = {}, kept = {}, search = "") =>
  openScreen(page, `/learn/${page}/${search}`, { answers: { ...saves, ...spoken, ...played, ...answers }, kept });

/** By a key or a screen reader: where a sweet hangs or a tile lies is not known without a layout. */
const click = (screen: Screen, title: string, selector: string, which: number) =>
  screen.act(title, () => (document.querySelectorAll(selector)[which] as HTMLElement).click());
const feed = (screen: Screen, sweet: number) => click(screen, `feeds sweet ${sweet + 1}`, "main .sweet", sweet);
const tile = (screen: Screen, cell: number) => click(screen, `tile ${cell}`, "main [data-cell]", cell);

it("feeds the monster to the end of a level", async () => {
  const screen = await open("feed");
  await screen.press("web.feed.calm");
  await screen.press("web.feed.start");
  await feed(screen, 0);
  await screen.wait(1000);
  await feed(screen, 0);
  await screen.press("web.feed.pause");
  await screen.wait(400);
  await screen.press("web.snake.next");
  while (document.querySelector("main .sweet")) {
    await feed(screen, 2);
    if (screen.has("web.snake.next")) {
      await screen.wait(400);
      await screen.press("web.snake.next");
    } else await screen.wait(1000);
  }
  await screen.press("web.translate.save: Flasche");
  screen.answer({ "POST /games/snake/starters": new Refusal(500) });
  await screen.press("web.translate.save: der Baum");
  await screen.press("web.feed.saveAll");
  screen.answer({ "POST /games/snake/starters": { entryId: 906 } });
  await screen.press("web.feed.saveAll");
  await screen.press("web.feed.nextLevel");
  expectStory(screen);
  expect(localStorage.getItem("polyglot.feed")).toMatchSnapshot("kept");
});

it("lets the sweets fall, pauses, and ends on the third life", async () => {
  const screen = await open("feed");
  await screen.press("web.games.threeLives");
  await screen.press("web.scene.night");
  await screen.press("web.feed.start");
  await screen.press("web.feed.pause");
  await screen.wait(30_000);
  await screen.press("web.feed.resume");
  for (let i = 0; i < 3; i++) {
    await screen.wait(30_000);
    await screen.press("web.snake.next");
  }
  await screen.press("web.feed.retry");
  await screen.press("web.feed.leave");
  expectStory(screen);
});

it("feeds by ear, and writes the word that cannot be heard", async () => {
  const screen = await open("feed", {
    "GET /games/snake/starters/audio": (_: never, { searchParams }: URL) =>
      searchParams.get("id") === "tree" ? OFFLINE : new Blob(["word"]),
  });
  await screen.press("web.feed.way.ear");
  await screen.press("web.feed.start");
  await screen.press("web.feed.ear.again");
  await feed(screen, 0);
  await screen.wait(2000);
  await screen.press("web.run.sound");
  await feed(screen, 2);
  await screen.wait(400);
  await screen.press("web.feed.ear.again");
  await screen.press("web.snake.next");
  expectStory(screen);
});

it("feeds words of the day's plan, in its language, and says what went wrong", async () => {
  const learning = await open("feed", { "GET /me": { ...plain["GET /me"], learnsByPath: true } }, {}, "?path=de.learn");
  await learning.press("web.feed.allLangs");
  learning.answer({ "POST /games/feed": new Refusal(500) });
  await learning.press("web.feed.start");
  learning.answer({ "POST /games/feed": { audio: "off", game: null } });
  await learning.press("web.common.retry");
  expectStory(learning);
  const stuck = await open("feed", { "POST /games/feed/words/1": OFFLINE });
  await stuck.press("web.feed.start");
  await feed(stuck, 0);
  stuck.answer({ "POST /games/feed/words/1": null });
  await stuck.press("web.common.retry");
  expectStory(stuck);
});

const dealt = createSnakeSession({
  seed: "pin",
  languageCode: "de",
  level: "B1",
  items: [
    { entryId: 1, answer: "Haus", clue: "дом", kind: "word" },
    { entryId: null, starterId: "bottle", answer: "Ei", clue: "яйцо", kind: "word" },
    { entryId: 3, answer: "Tee", clue: "чай", kind: "word", elsewhere: true },
  ],
});
const snake = { "POST /games/snake": { audio: "ok", game: dealt } };
/** Presses the letters of the word on the board one after another. */
async function spell(screen: Screen, letters = 99): Promise<void> {
  const word = document.querySelector("main h2")?.textContent?.trim();
  const session = JSON.parse(localStorage.getItem("polyglot.snake") ?? "null").game;
  expect(session.items[session.index].clue).toBe(word);
  await screen.act(`spells ${session.items[session.index].answer.slice(0, letters)}`, () => {
    for (const cell of session.board.path.slice(0, letters))
      (document.querySelectorAll("main [data-cell]")[cell] as HTMLElement).click();
  });
}

it("spells the words of the snake, with a miss, a hint and a skip", async () => {
  const screen = await open("snake", snake, { "web.gameTranslation": "off" });
  const { path, cells } = dealt.board ?? { path: [], cells: [] };
  await tile(screen, path[0] ?? 0);
  const wrong = cells.findIndex((_, cell) => Math.abs(cell - (path[0] ?? 0)) === 1 && cell !== path[1]);
  await tile(screen, wrong);
  await screen.press("web.snake.hint");
  await spell(screen, 2);
  await screen.press("web.snake.reset");
  await spell(screen);
  await screen.wait(1200);
  await screen.press("web.snake.skip");
  await screen.press("web.games.openWord");
  await screen.press("web.games.reveal");
  await screen.press("web.translate.save");
  await screen.press("web.translate.removeFromDictionary");
  screen.answer({ "POST /dictionary/900/restore": new Refusal(500) });
  await screen.press("web.translate.save");
  await screen.wait(5000);
  await screen.key("Escape");
  await screen.press("web.snake.next");
  await screen.press("web.snake.skip");
  await screen.wait(3000);
  await screen.press("web.games.history");
  expectStory(screen);
  expect(localStorage.getItem("polyglot.snake")).toMatchSnapshot("kept");
});

it("goes on with the snake left today, in another language on request", async () => {
  const first = await open("snake", snake);
  await first.press("web.snake.skip");
  await first.wait(3000);
  const kept = { "polyglot.snake": localStorage.getItem("polyglot.snake") ?? "" };
  const again = await open("snake", snake, kept);
  await again.press("web.games.language");
  await again.press("web.feed.allLangs");
  again.answer({ "POST /games/snake": new Refusal(500) });
  await again.press("web.games.language");
  await again.key("ArrowDown");
  expectStory(again);
  const nothing = await open("snake", { "POST /games/snake": { audio: "off", game: null } });
  expectStory(nothing);
  const refused = await open("snake", { "POST /games/snake": new Refusal(500) });
  refused.answer(snake);
  await refused.press("web.common.retry");
  expectStory(refused);
});

it("takes the words missed in one game to the other", async () => {
  const missed = JSON.stringify({
    to: "snake",
    at: Date.parse("2026-12-05T09:59:30Z"),
    language: "de",
    again: [1],
    againStarters: ["bottle"],
  });
  const screen = await open("snake", snake, { "polyglot.missedWords": missed });
  for (let i = 0; i < 3; i++) {
    await screen.press("web.snake.skip");
    await screen.press("web.snake.next");
  }
  await screen.act("to the other game", () => {
    const link = document.querySelector<HTMLAnchorElement>('main a[href="/learn/feed/"]');
    link?.addEventListener("click", (event) => event.preventDefault());
    link?.click();
  });
  expectStory(screen);
  expect([
    localStorage.getItem("polyglot.missedWords"),
    localStorage.getItem("polyglot.gamesFinished"),
  ]).toMatchSnapshot("handed over");
});

it("explains words to the monster", async () => {
  const screen = await open("explain");
  await screen.press("web.games.reveal");
  await screen.type("web.explain.placeholder", "Man schläft dort");
  await screen.press("web.explain.send");
  await screen.press("web.translate.save: wohnen");
  screen.answer({ "POST /games/explain/words": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("web.translate.save: das Gebäude");
  await screen.press("web.translate.removeFromDictionary");
  await screen.press("web.snake.next");
  await screen.type("web.explain.placeholder", "Es hat ein Dach");
  await screen.press("web.explain.send");
  await screen.press("web.snake.next");
  await screen.press("web.translate.save: Flasche");
  await screen.press("web.snake.again");
  await screen.press("web.snake.skip");
  expectStory(screen);
  expect(localStorage.getItem("polyglot.explain")).toMatchSnapshot("kept");
});

it("gives a description back that was not judged", async () => {
  const describe = "POST /games/explain/descriptions";
  const screen = await open("explain", { [describe]: { status: "named", said: "Haus", guesses: [] } });
  await screen.type("web.explain.placeholder", "Ein Haus");
  await screen.press("web.explain.send");
  screen.answer({ [describe]: { status: "other_language", guesses: [] } });
  await screen.press("web.explain.send");
  screen.answer({ [describe]: new Refusal(500) });
  await screen.press("web.explain.send");
  screen.answer({ [describe]: new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("web.explain.send");
  const kept = { "polyglot.explain": localStorage.getItem("polyglot.explain") ?? "" };
  screen.answer({ [describe]: new Refusal(404, { code: "not_found" }) });
  await screen.press("web.explain.send");
  expectStory(screen);
  const back = await open("explain", {}, kept);
  await back.press("web.games.language");
  await back.press("web.feed.allLangs");
  expectStory(back);
  const nothing = await open("explain", { "POST /games/explain": { audio: "off", game: null } });
  expectStory(nothing);
});

it("lists the games, with a word about the learner's own", async () => {
  const screen = await open("games");
  expectStory(screen);
  const nobody = await open("games", { "GET /review/next": { card: null, dueCount: 0 } });
  expectStory(nobody);
  const offline = await open(
    "games",
    { "GET /review/next": OFFLINE },
    { "web.games.ownWords": JSON.stringify({ waiting: 0, none: false }) },
  );
  expectStory(offline);
});
