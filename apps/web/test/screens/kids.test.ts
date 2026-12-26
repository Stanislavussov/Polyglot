/** Spec — the section for children: a lesson to its sticker, mistakes, a lesson left and found again, the voice and the music. */
import { expect, it } from "vitest";
import { type Answers, expectStory, openScreen, putAway, type Screen, withAudioContext } from "./screen";

const open = (answers: Answers = {}, kept: Record<string, string> = {}) =>
  openScreen("kids", "/learn/kids/", {
    answers,
    kept,
    before() {
      withAudioContext();
      HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
        this.open = true;
      };
    },
  });
const kept = (key = "polyglot.kids") => JSON.parse(localStorage.getItem(key) ?? "null");
const now = () => {
  const { steps, index } = kept().unfinished;
  return steps[index];
};
const stage = <Kind extends Element = HTMLElement>(selector: string) => [
  ...document.querySelectorAll<Kind>(`dialog ${selector}`),
];
/** Every clip of the voice is over at once; the silences between them pass. */
const listen = (screen: Screen, ms = 9000) => screen.wait(ms);
const done = () => document.querySelector("dialog .sticker") !== null;

/** Gives the answer to the step on the stage. */
async function answer(screen: Screen): Promise<void> {
  const step = now();
  if (step.type === "meet") return screen.press("web.kids.next");
  if (step.type === "pairs") {
    const [first] = stage(".choice-tile").flatMap((tile, at) => (tile.classList.contains("right") ? [] : [at]));
    const second = step.cards.findIndex((card: string, at: number) => at !== first && card === step.cards[first ?? 0]);
    for (const at of [first ?? 0, second]) {
      await screen.act(`turns card ${at + 1}`, () => stage(".choice-tile")[at]?.click());
      await screen.wait(1000);
    }
    return;
  }
  if (step.type === "arrange") {
    const used = stage(".piece.used").length;
    const at = stage(".piece").findIndex(
      (tile) => !tile.classList.contains("used") && tile.textContent === step.pieces[used],
    );
    return screen.act(`puts tile ${at + 1}`, () => stage(".piece")[at]?.click());
  }
  const slot = stage(".slot .kids-picture, .slot img, .slot svg").length > 0 ? 1 : 0;
  const right = step.type === "find" ? step.item : step.sentence.slots[slot];
  const shown = step.type === "find" ? step.options : step.options[slot];
  await screen.act(`taps ${right}`, () => stage(".choice-tile")[shown.indexOf(right)]?.click());
}

it("is played to the sticker, with a mistake on the way, and goes on to the next lesson", {
  timeout: 60_000,
}, async () => {
  const screen = await open();
  await screen.press("web.kids.start");
  await listen(screen);
  let isWrong = false;
  for (let i = 0; i < 60 && !done(); i++) {
    const step = now();
    if (step.type === "find" && !isWrong) {
      isWrong = true;
      const wrong = step.options.findIndex((option: string) => option !== step.item);
      await screen.act("taps a wrong one", () => stage(".choice-tile")[wrong]?.click());
      await listen(screen);
    }
    await answer(screen);
    await listen(screen);
  }
  await screen.press("web.kids.next");
  expectStory(screen);
  expect(kept()).toMatchSnapshot("kept");
});

const saved = (over: object) => ({
  "polyglot.kids": JSON.stringify({
    done: 4,
    next: 4,
    lastDay: null,
    today: 0,
    knowledge: {},
    unfinished: null,
    level: "spelling",
    pull: 0,
    ...over,
  }),
});

it("is written: words, pairs and letters to arrange", { timeout: 60_000 }, async () => {
  const screen = await open({}, saved({}));
  await screen.press("web.kids.start");
  await listen(screen);
  for (let i = 0; i < 90 && !done(); i++) {
    await answer(screen);
    await listen(screen, 5000);
  }
  expectStory(screen);
});

it("asks again when nobody answers, is left by holding the cross and found again", async () => {
  const screen = await open();
  await screen.press("web.kids.start");
  await listen(screen);
  await screen.press("web.kids.next");
  await listen(screen, 60_000);
  await screen.press("web.kids.repeat");
  await screen.press("web.kids.music");
  await screen.act("presses the cross shortly", () => {
    const [cross] = stage(".hold");
    for (const type of ["keydown", "keyup"])
      cross?.dispatchEvent(new KeyboardEvent(type, { key: "Enter", bubbles: true }));
  });
  await screen.act("puts the page away and comes back", async () => {
    putAway(true);
    await Promise.resolve();
    putAway(false);
  });
  await screen.act("holds the cross", () =>
    stage(".hold")[0]?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })),
  );
  await screen.wait(2500);
  const left = { "polyglot.kids": localStorage.getItem("polyglot.kids") ?? "" };
  expect(kept()).toMatchSnapshot("kept");
  expectStory(screen);
  const back = await open({}, left);
  await back.press("web.kids.start");
  expectStory(back);
});

it("speaks the language the parent picked, and falls asleep after the third lesson of a day", {
  timeout: 60_000,
}, async () => {
  const day = Math.floor(
    (Date.parse("2026-12-05T10:00:00Z") / 60_000 - new Date("2026-12-05T10:00:00Z").getTimezoneOffset()) / 1440,
  );
  const screen = await open({}, saved({ level: "words", lastDay: day, today: 2 }));
  await screen.press("Русский");
  await screen.key("Enter", "Deutsch");
  await screen.press("web.kids.music");
  await screen.press("web.kids.start");
  await listen(screen);
  for (let i = 0; i < 90 && !done(); i++) {
    await answer(screen);
    await listen(screen, 5000);
  }
  await listen(screen);
  expectStory(screen);
  expect(localStorage.getItem("polyglot.kids.voice")).toBe("de");
});

it("says so when the voice does not come", async () => {
  const screen = await open({ "GET /kids/audio/en/lets-play.mp3": null });
  const { Refusal } = await import("./screen");
  screen.answer({ "GET /kids/audio/en/lets-play.mp3": new Refusal(404) });
  await screen.press("web.kids.start");
  expectStory(screen);
});
