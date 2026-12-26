/**
 * Spec — the first steps: languages, level, then the words of three short games, and what was met in them with an offer
 * for the first day. The run is a stand-in here (`stand-ins/run-engine.ts`).
 */
import { expect, it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal, type Screen, withAudioContext } from "./screen";

const plain = fixtures(false, "en");
const settings = plain["GET /settings"];
const dealt = plain["GET /onboarding/words"];
// The canned one ends with the day the check runs on.
const ending = plain["POST /onboarding/complete"];
const complete = { ...ending, offer: { ...ending.offer, endsAt: "2026-12-06T00:00:00Z" } };
const spoken = { "GET /games/snake/starters/audio": () => new Blob(["word"]) };
const open = async (answers: Answers = {}, address = "/welcome/") => {
  const screen = await openScreen("welcome", address, {
    answers: {
      "POST /onboarding/step": {},
      "GET /onboarding": { onboarded: false, step: 3 },
      "POST /onboarding/complete": complete,
      ...spoken,
      ...answers,
    },
    before: withAudioContext,
  });
  // At hand already: how long the game takes to load must not show in the times of a story.
  await Promise.all([import("@polyglot/core/run-phrases.json"), import("../../src/platform/phrase-run/engine")]);
  return screen;
};
const learning = (...learningLangs: string[]) => ({ "GET /settings": { ...settings, learningLangs } });

/** By a key or a screen reader: where a sweet hangs or a tile lies is not known without a layout. */
const click = (screen: Screen, title: string, selector: string, cells: number[]) =>
  screen.act(title, () => {
    for (const cell of cells) (document.querySelectorAll(selector)[cell] as HTMLElement).click();
  });
const feed = (screen: Screen, text: string) =>
  screen.act(`feeds ${text}`, () =>
    [...document.querySelectorAll<HTMLElement>("main .sweet")]
      .find((sweet) => sweet.textContent?.includes(text))
      ?.click(),
  );
const spell = (screen: Screen) =>
  click(screen, "spells the word", "main [data-cell]", dealt.words.snake.board?.path ?? []);

it("goes from the native language to the first game", async () => {
  const screen = await open({ "GET /onboarding": { onboarded: false, step: 1 } });
  await screen.press("English", 0);
  await screen.press("Čeština", 0);
  await screen.press("Čeština", 0);
  screen.answer({ "PATCH /settings": new Refusal(500) });
  await screen.press("web.welcome.next");
  screen.answer({ "PATCH /settings": settings });
  await screen.press("web.welcome.next");
  await screen.wait(500);
  await screen.press("web.welcome.level.A2");
  await screen.wait(500);
  await screen.press("web.welcome.back");
  await screen.wait(500);
  screen.answer({ "GET /onboarding/words": new Refusal(500) });
  while (screen.has("web.welcome.level.A1")) {
    await screen.press("web.welcome.level.A1");
    await screen.wait(500);
  }
  const late = new Late();
  screen.answer({ "GET /onboarding/words": late });
  await screen.press("web.common.retry");
  await screen.act("the words come", () => late.give(dealt));
  expectStory(screen);
});

it("feeds, spells, and ends with the words that were met", async () => {
  const screen = await open(learning("de"));
  await feed(screen, "Flasche");
  await screen.wait(2000);
  await screen.press("web.run.sound");
  await feed(screen, "Katze");
  await screen.wait(500);
  await screen.press("web.welcome.next");
  for (let i = 0; i < 6 && document.querySelector("main .sweet"); i++) {
    await feed(screen, i === 0 ? "Haus" : "Baum");
    await screen.wait(3000);
  }
  await screen.press("web.snake.hint");
  await spell(screen);
  await screen.wait(3000);
  await screen.press("web.snake.skip");
  await screen.wait(500);
  await screen.press("web.games.openWord(word=Flasche)");
  screen.answer({ "POST /plan/checkout": new Refusal(500) });
  await screen.press("web.offer.buy(price=€5)");
  screen.answer({ "POST /plan/checkout": new Refusal(409, { code: "offer_ended" }) });
  await screen.press("web.offer.buy(price=€5)");
  expectStory(screen);
});

it("runs by phrases with whoever learns English", async () => {
  const screen = await open(learning("en", "de"));
  await screen.press("web.snake.skip");
  await screen.wait(500);
  await screen.press("web.snake.skip");
  await screen.wait(500);
  await screen.press("web.run.start");
  await screen.wait(500);
  screen.answer({ "POST /onboarding/complete": new Refusal(500) });
  await screen.press("web.snake.skip");
  await screen.wait(500);
  screen.answer({ "POST /onboarding/complete": complete });
  await screen.press("web.common.retry");
  screen.answer({ "POST /plan/checkout": { url: "https://pay.test/1" } });
  await screen.press("web.offer.buy(price=€5)");
  expectStory(screen);
});

it("asks whoever a friend brought for the languages alone", async () => {
  const at = { "GET /onboarding": { onboarded: false, step: 1 }, ...learning() };
  const screen = await open(at, "/welcome/?next=%2Ffriends%2F%3Finvite%3Dw.audit");
  await screen.press("web.welcome.next");
  expectStory(screen);
});

it("ends at once for whoever has been through it", async () => {
  const done = { trial: null, offer: null };
  const screen = await open({ "GET /onboarding": { onboarded: true, step: 3 }, "POST /onboarding/complete": done });
  expectStory(screen);
  expect(localStorage.getItem("polyglot.feed")).toBeNull();
});
