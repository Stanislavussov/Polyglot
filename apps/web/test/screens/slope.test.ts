/** Spec — Word slope: one ride with right and wrong jumps, the sound and the pause, what it leaves behind, and its settings. */
import { expect, it } from "vitest";
import { type Answers, expectStory, openScreen, type Screen, withAudioContext } from "./screen";

const open = async (answers: Answers = {}, kept: object | null = null) => {
  const screen = await openScreen("slope", "/learn/slope/", {
    answers,
    kept: kept ? { "polyglot.slope": JSON.stringify(kept) } : {},
    before: withAudioContext,
  });
  // At hand already: how long the game takes to load must not show in the times of a story.
  await Promise.all([import("@polyglot/core/slope-pairs.json"), import("../../src/platform/slope/game")]);
  return screen;
};
const kept = () => JSON.parse(localStorage.getItem("polyglot.slope") ?? "null");
const jumpBy = (screen: Screen, code: string) =>
  screen.act(`the key ${code}`, () => window.dispatchEvent(new KeyboardEvent("keydown", { code })));

it("rides to the end, jumping at some words", { timeout: 60_000 }, async () => {
  const screen = await open();
  await screen.press("web.slope.start");
  await jumpBy(screen, "Space");
  await jumpBy(screen, "KeyM");
  await jumpBy(screen, "KeyP");
  await screen.press("web.feed.resume");
  await jumpBy(screen, "KeyM");
  for (let i = 0; i < 200 && !screen.has("web.slope.done"); i++) {
    if (i % 2) await screen.press("web.slope.jump");
    else await screen.wait(3000);
  }
  await screen.press("web.audio.listen");
  await screen.press("web.translate.save: ");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});

it("is set up and left, and says when it cannot open", async () => {
  const screen = await open({}, { level: "B1", calm: true });
  await screen.press("web.slope.collocation");
  await screen.press("A2");
  await screen.press("web.feed.calm");
  await screen.press("web.run.sound");
  await screen.press("web.slope.start");
  await jumpBy(screen, "Escape");
  await screen.press("web.feed.leave");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});
