/**
 * Spec — Crack the code: five locks opened by clues, their words offered after the game, a game left halfway found again.
 */
import { expect, it } from "vitest";
import { type Answers, expectStory, openScreen, Refusal, type Screen } from "./screen";

const open = (answers: Answers = {}, kept = {}) => openScreen("lock", "/learn/lock/", { answers, kept });
const kept = () => JSON.parse(localStorage.getItem("polyglot.lock") ?? "null");
/** Sets the dials as told: words are chosen, digits typed. */
const setDials = (screen: Screen, title: string, dials: readonly number[]) =>
  screen.act(title, () => {
    dials.forEach((option, dial) => {
      const words = document.querySelectorAll<HTMLInputElement>("main fieldset");
      if (words.length > 0) {
        const word = words[dial]?.querySelectorAll<HTMLInputElement>("input")[option];
        if (word) word.checked = true;
        word?.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
      document
        .querySelectorAll("main [role=spinbutton]")
        [dial]?.dispatchEvent(new KeyboardEvent("keydown", { key: String(option), bubbles: true, cancelable: true }));
    });
  });
const now = () => kept().locks[kept().index];

it("opens five locks, with a wrong code, a translation and a code shown", async () => {
  const screen = await open();
  await screen.press("web.lock.level.medium");
  await screen.press("web.feed.start");
  const code: number[] = now().code;
  await setDials(
    screen,
    "sets a wrong code",
    code.map((option) => (option + 1) % 4),
  );
  await screen.press("web.lock.open");
  await screen.press("web.lock.translate");
  await screen.press("web.lock.words");
  await setDials(screen, "sets the code", code);
  await screen.press("web.lock.open");
  await screen.press("web.lock.next");
  await screen.press("web.lock.show");
  await screen.press("web.lock.translate", 1);
  const left = { "polyglot.lock": localStorage.getItem("polyglot.lock") ?? "" };
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");

  const back = await open({}, left);
  await back.press("web.lock.next");
  while (kept().index < 5) {
    await setDials(back, "sets the code", now().code);
    await back.press("web.lock.open");
    await back.press(kept().index === 4 ? "web.welcome.finish" : "web.lock.next");
  }
  await back.press("web.translate.save", 1);
  back.answer({ "POST /games/lock/phrases": new Refusal(500) });
  await back.press("web.translate.save", 1);
  expectStory(back);
});

it("is played in another language, or in all of them", async () => {
  const screen = await open();
  await screen.press("web.feed.allLangs");
  await screen.press("web.feed.start");
  await screen.press("web.games.language");
  await screen.press("Deutsch");
  expectStory(screen);
});
