/** Spec — Wave: phrases found on the dial by ear, put together from tiles, their words kept; by the bar alone with the sound off. */
import { expect, it } from "vitest";
import {
  type Answers,
  expectStory,
  OFFLINE,
  openScreen,
  putAway,
  Refusal,
  type Screen,
  withAudioContext,
} from "./screen";

const open = async (answers: Answers = {}, kept: object | null = null, before = withAudioContext) => {
  const screen = await openScreen("radio", "/learn/radio/", {
    answers,
    kept: kept ? { "polyglot.radio": JSON.stringify(kept) } : {},
    before,
  });
  // At hand already: how long such a file takes to read must not show in the times of a story.
  await import("@polyglot/core/run-phrases.json");
  return screen;
};
const kept = () => JSON.parse(localStorage.getItem("polyglot.radio") ?? "null");

/** Turns the knob up from the bottom of the dial until the voice is clear, and lets it rest. */
const tuneIn = (screen: Screen) =>
  screen.act("finds the wave", () => {
    const knob = document.querySelector("main [role=slider]");
    const turn = (key: string) => knob?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    return (async () => {
      turn("Home");
      for (let i = 0; i < 400; i++) {
        await Promise.resolve();
        if (knob?.getAttribute("aria-valuetext") === "web.radio.signal.hold") return;
        turn("ArrowUp");
      }
      throw new Error("no wave on the dial");
    })();
  });
const rest = (screen: Screen) => screen.wait(700);
/** Puts these words on the line, in this order. */
const say = (screen: Screen, words: readonly string[]) =>
  screen.act(`says "${words.join(" ")}"`, async () => {
    for (const word of words) {
      const tiles = [...document.querySelectorAll<HTMLButtonElement>("main [aria-labelledby=radio-task] button")];
      tiles.find((tile) => !tile.disabled && tile.textContent === word)?.click();
      await Promise.resolve();
    }
  });
const tiles = () =>
  [...document.querySelectorAll("main [aria-labelledby=radio-task] button")].map((tile) => tile.textContent ?? "");
/** The phrase on the air, read off the recording that was last asked for. */
async function phrases(): Promise<Map<string, string>> {
  const { fullPhrase } = await import("@polyglot/core/run-phrases");
  const all = (await import("@polyglot/core/run-phrases.json")).default as unknown as Parameters<
    typeof fullPhrase
  >[0][];
  return new Map(all.map((phrase) => [phrase.id, fullPhrase(phrase)]));
}
const onAir = (screen: Screen): string =>
  [...screen.story().matchAll(/\/run\/audio\/([\w-]+)\.mp3/g)].at(-1)?.[1] ?? "";
const wordsOf = (phrase: string): string[] =>
  phrase
    .replace(/[.,!?]/g, "")
    .toLowerCase()
    .split(" ");

it("catches six waves: wrong first, slowly, given up, and keeps their words", async () => {
  const known = await phrases();
  const screen = await open({ "POST /games/radio/words": null });
  await screen.press("web.radio.start");
  await screen.press("web.radio.higher");
  await tuneIn(screen);
  await rest(screen);
  const words = wordsOf(known.get(onAir(screen)) ?? "");
  const extra = tiles().find((tile) => !words.includes(tile.toLowerCase())) ?? "";
  await say(screen, [extra]);
  await screen.press("web.rules.check");
  await screen.press(extra);
  await say(screen, words.slice(0, 1));
  await screen.press("web.rules.check");
  await screen.press("web.radio.slow");
  await screen.press("web.audio.listen");
  await screen.press("web.radio.show");
  await screen.press("web.translate.save");
  screen.answer({ "POST /games/radio/words": new Refusal(429, { resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("web.translate.save", 1);
  screen.answer({ "POST /games/radio/words": OFFLINE });
  await screen.press("web.translate.save", 1);
  await screen.press("web.radio.next");
  for (let wave = 1; wave < 6; wave++) {
    await tuneIn(screen);
    await rest(screen);
    const right = tiles();
    await say(
      screen,
      wordsOf(known.get(onAir(screen)) ?? "").map((word) => right.find((tile) => tile.toLowerCase() === word) ?? word),
    );
    await screen.press("web.rules.check");
    if (!screen.has("web.radio.words")) await screen.press("web.radio.show");
    await screen.press(wave === 5 ? "web.welcome.finish" : "web.radio.next");
  }
  await screen.press("web.audio.listen");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});

it("is played by the bar with the sound off, and by the translation when a recording does not come", async () => {
  const screen = await open({}, { level: "A2", sound: false });
  await screen.press("web.radio.start");
  await tuneIn(screen);
  await rest(screen);
  await screen.press("web.run.sound");
  await screen.press("web.run.sound");
  await screen.press("web.radio.show");
  await screen.press("web.radio.next");
  await screen.press("web.run.sound");
  await screen.act("puts the page away and comes back", async () => {
    putAway(true);
    await Promise.resolve();
    putAway(false);
  });
  expectStory(screen);
});

it("goes on in writing without the recordings", async () => {
  // No Web Audio at all: nothing of a wave can be heard.
  const screen = await open({}, null, () => undefined);
  await screen.press("web.run.sound");
  await screen.press("web.run.sound");
  await screen.press("B1");
  await screen.press("web.radio.start");
  await tuneIn(screen);
  await rest(screen);
  expectStory(screen);
});
