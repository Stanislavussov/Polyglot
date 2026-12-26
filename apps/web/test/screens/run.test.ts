/**
 * Spec — Run by the phrase: its settings, topics and shop, what a run is given and what it brings, and the ways out of it.
 * The run itself, drawn with WebGL, is a stand-in here (`stand-ins/run-engine.ts`); its rules have tests of their own.
 */
import { expect, it } from "vitest";
import { type Answers, expectStory, OFFLINE, openScreen, putAway, withAudioContext } from "./screen";

interface Game {
  options: Record<string, (...what: never[]) => void> & { phrases: Phrase[] };
  sound: { say: (clip: string) => void };
}
interface Phrase {
  id: string;
  parts: (string | string[])[];
}
const game = () => (window as unknown as { run: Game }).run;
const tell =
  (what: string, ...args: unknown[]) =>
  () =>
    game().options[what]?.(...(args as never[]));

const open = async (answers: Answers = {}, kept: object | null = null) => {
  const screen = await openScreen("run", "/learn/run/", {
    answers,
    kept: kept ? { "polyglot.run": JSON.stringify(kept) } : {},
    before: withAudioContext,
  });
  // At hand already: how long the game takes to load must not show in the times of a story.
  await Promise.all([import("@polyglot/core/run-phrases.json"), import("../../src/platform/phrase-run/engine")]);
  return screen;
};
const kept = () => JSON.parse(localStorage.getItem("polyglot.run") ?? "null");
const hud = (over: object = {}) => ({
  phrase: game().options.phrases[0],
  filled: 0,
  missedPart: null,
  words: null,
  lane: 1,
  done: 0,
  total: 10,
  lives: null,
  coins: 0,
  worth: 1,
  spare: true,
  shield: false,
  magnet: false,
  hinted: false,
  hunt: null,
  note: null,
  ...over,
});

it("runs, with the words of a gate, a hint, a pause and the sound turned off, to a new record", async () => {
  const screen = await open();
  await screen.press("web.run.start");
  await screen.act("the run shows itself", tell("onHud", hud()));
  const words = ["at", "", "on"];
  await screen.act("a gate comes", tell("onHud", hud({ words, lane: 0, note: "dash" })));
  await screen.press("on");
  await screen.act("the word is chosen", tell("onHud", hud({ words, lane: 2, note: "stackAgain" })));
  await screen.press("on");
  await screen.press("web.run.hint(");
  await screen.act("the hint is used", tell("onSpend", "hint"));
  for (const code of ["ArrowLeft", "KeyD", "Space", "KeyS", "KeyM", "KeyP"])
    await screen.act(`the key ${code}`, () => window.dispatchEvent(new KeyboardEvent("keydown", { code })));
  await screen.press("web.feed.resume");
  await screen.press("web.run.sound");
  await screen.act("says a line", () => game().sound.say("good1"));
  const { phrases } = game().options;
  await screen.act("gathers", tell("onCoins", 30));
  await screen.act("gets one right", tell("onMet", phrases[0]?.id, true));
  await screen.act("misses one", tell("onMet", phrases[1]?.id, false));
  const lives = { lives: 2, spare: false, shield: true, magnet: true, worth: 2, coins: 30, filled: 1, missedPart: 1 };
  await screen.act("looks different", tell("onHud", hud({ ...lives, note: "word", hunt: { word: "moon", got: 4 } })));
  await screen.act("spells a word", tell("onHud", hud({ note: "letter", hunt: { word: "moon", got: 2 } })));
  const result = { won: true, right: 1, gates: 2, best: 1, coins: 30, missed: phrases.slice(1, 2) };
  await screen.act("ends", tell("onEnd", result));
  await screen.press("web.audio.listen");
  await screen.press("web.translate.save: ");
  expect(kept()).toMatchSnapshot("kept");
  await screen.press("web.run.again");
  await screen.act("leaves the page", () => screen.press("web.learn.hub.group.play"));
  expectStory(screen);
});

it("is left halfway, and stands still while nobody watches", async () => {
  const screen = await open(
    {},
    { taught: true, level: "A1", threeLives: true, bag: { life: 3, hint: 0, shield: 1 }, runs: 2 },
  );
  await screen.press("web.run.start");
  await screen.act("the run shows itself", tell("onHud", hud({ lives: 3 })));
  await screen.act("puts the page away", () => putAway(true));
  await screen.press("web.feed.leave");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});

it("is set up: the level, the topics, the switches and the shop", async () => {
  const screen = await open({}, { coins: 900, bag: { life: 2, hint: 1, shield: 0 } });
  await screen.press("web.run.shop.open");
  await screen.press("web.run.shop.buy(item=web.run.shop.hint");
  await screen.press("web.run.shop.buy(item=web.run.shop.trail");
  await screen.press("web.run.shop.buy(item=web.run.shop.shield");
  await screen.key("Escape");
  await screen.press("web.run.topics: web.run.topics.all");
  await screen.press("web.run.topics.all");
  await screen.press("web.run.topic.idiom");
  await screen.key("Escape");
  await screen.press("B2");
  await screen.press("web.feed.calm");
  await screen.press("web.games.threeLives");
  await screen.press("web.run.voice");
  await screen.press("web.run.sound");
  await screen.press("web.run.start");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});

it("is for who learns English", async () => {
  const { fixtures } = await import("../../scripts/visual-audit/fixtures.mjs");
  const settings = { ...fixtures(false, "en")["GET /settings"], learningLangs: ["de"] };
  const screen = await open({ "GET /settings": settings });
  expectStory(screen);
});

it("says that the dictionary did not take a phrase", async () => {
  const screen = await open({ "POST /games/run/phrases": OFFLINE, "POST /games/run/phrases/saved": { ids: [] } });
  await screen.press("web.run.start");
  const { phrases } = game().options;
  await screen.act(
    "ends",
    tell("onEnd", { won: false, right: 0, gates: 1, best: 0, coins: 0, missed: phrases.slice(0, 1) }),
  );
  await screen.press("web.translate.save: ");
  expectStory(screen);
});
