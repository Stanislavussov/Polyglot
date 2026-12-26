/**
 * Spec — a lesson with a human teacher as a learner has it: where it sounds, the recording with its live text and its
 * warnings, the review at the end, and what is said when any of it cannot be had.
 */
import { expect, it, vi } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Ears, loud, refused, shareOf, silentShare, stopSharing, withEars } from "./microphone";
import { type Answers, expectStory, Late, openScreen, putAway, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const history = plain["GET /lessons"];
const review = plain["POST /lessons/l9/end"];
const open = (answers: Answers = {}, ears: Ears = { share: shareOf }, options = {}) =>
  openScreen("lesson", "/learn/lesson/", {
    answers: { "GET /lessons/l1": { ...review, id: "l1" }, ...answers },
    before: () => withEars(ears),
    ...options,
  });

/** One side speaks and falls silent long enough for the phrase to go to the server. */
const speaks = (screen: Screen, side: keyof typeof loud) =>
  screen.act(`the ${side} is heard`, async () => {
    loud[side] = 0.05;
    await vi.advanceTimersByTimeAsync(1500);
    loud[side] = 0;
    await vi.advanceTimersByTimeAsync(1100);
  });
const line = (turnId: number, text: string, role = "assistant") => ({ line: { turnId, role, text, mistakes: [] } });

it("records both sides, places the lines where they were said, and shows the review", async () => {
  const late = new Late();
  const screen = await open({ "POST /lessons/l9/chunk": late });
  await screen.press("web.lesson.start");
  await speaks(screen, "share");
  screen.answer({ "POST /lessons/l9/chunk": line(2, "Ins Kino.", "user") });
  await speaks(screen, "microphone");
  await screen.act("the first line comes", () => late.give(line(1, "Wohin gehst du?")));
  screen.answer({ "POST /lessons/l9/chunk": { line: null } });
  await speaks(screen, "microphone");
  await screen.press("web.lesson.end");
  await screen.press("web.lesson.review.again");
  expectStory(screen);
});

it("remembers where the lesson sounds, and offers only what the browser can give", async () => {
  const screen = await open();
  await screen.act("chooses the room", () => {
    const [, , room] = document.querySelectorAll<HTMLInputElement>("input[type=radio]");
    room?.click();
  });
  expectStory(screen);
  const kept = { "lesson.source": localStorage.getItem("lesson.source") ?? "" };
  expect(kept).toEqual({ "lesson.source": "mic" });
  expectStory(await open({}, { share: shareOf }, { kept }));
  expectStory(await open({}, {}, { kept: { "lesson.source": "tab" } }));
});

it("warns when a side is not heard, also from another tab, and shares again", async () => {
  const screen = await open();
  const title = document.title;
  await screen.press("web.lesson.start");
  await screen.wait(31_000);
  await screen.act("goes to the lesson's own tab", () => putAway(true));
  expect(document.title).toBe("web.lesson.titleWarn");
  await screen.act("comes back", () => putAway(false));
  expect(document.title).toBe(title);
  await speaks(screen, "share");
  await screen.act("stops sharing", stopSharing);
  await screen.press("web.lesson.reshare");
  const leaving = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(leaving);
  expect(leaving.defaultPrevented).toBe(true);
  await speaks(screen, "share");
  expectStory(screen);
});

it("says why it cannot listen", async () => {
  const ears: Ears[] = [
    { share: refused("NotAllowedError") },
    { share: refused("NotSupportedError") },
    { share: silentShare },
    { share: shareOf, microphone: refused("NotAllowedError") },
  ];
  for (const one of ears) {
    const screen = await open({}, one);
    await screen.press("web.lesson.start");
    expectStory(screen);
  }
  const screen = await open({ "POST /lessons": new Refusal(500) });
  await screen.press("web.lesson.start");
  screen.answer({
    "POST /lessons": new Refusal(403, { code: "lesson_limit" }),
    "GET /lessons": { ...history, lessonsLeft: 0 },
  });
  await screen.press("web.lesson.start");
  expectStory(screen);
});

it("stops at the end of its hour, and when the server takes no more", async () => {
  const screen = await open({ "GET /lessons": { ...history, maxLessonMin: 1 } });
  await screen.press("web.lesson.start");
  await speaks(screen, "microphone");
  await screen.wait(60_000);
  await screen.press("web.lesson.end");
  expectStory(screen);
  const closed = await open({ "POST /lessons/l9/chunk": new Refusal(409, { code: "lesson_ended" }) });
  await closed.press("web.lesson.start");
  await speaks(closed, "microphone");
  expectStory(closed);
});

it("goes on without a phrase that was lost, and asks for the review again", async () => {
  const screen = await open({
    "POST /lessons/l9/chunk": new Refusal(400),
    "POST /lessons/l9/end": new Refusal(500),
  });
  await screen.press("web.lesson.start");
  await speaks(screen, "microphone");
  await screen.press("web.lesson.end");
  await screen.press("web.talk.retry");
  screen.answer({ "POST /lessons/l9/end": review });
  await screen.press("web.talk.retry");
  expectStory(screen);
  const late = new Late();
  const slow = await open({ "POST /lessons/l9/chunk": late, "POST /lessons/l9/end": new Refusal(500) });
  await slow.press("web.lesson.start");
  await speaks(slow, "microphone");
  await slow.press("web.lesson.end");
  await slow.wait(45_000);
  await slow.press("web.lesson.history");
  expectStory(slow);
});

it("opens the review of an earlier lesson, also by its link", async () => {
  const screen = await open({ "GET /lessons/l2": new Refusal(500) });
  await screen.press("web.talk.historyMistakes(count=6)");
  await screen.press("web.lesson.review.again");
  await screen.press("Dec 18");
  expectStory(screen);
  const linked = await openScreen("lesson", "/learn/lesson/?session=l1", {
    answers: { "GET /lessons/l1": { ...review, id: "l1" } },
    before: () => withEars(),
  });
  expectStory(linked);
});

it("tells who has no lessons, or cannot read the list", async () => {
  expectStory(await open({ "GET /lessons": new Refusal(403, { code: "feature_locked" }) }));
  expectStory(await open({ "GET /lessons": new Refusal(500) }));
  expectStory(await open({ "GET /lessons": { ...history, lessonsLeft: 0, lessonLimit: 0, items: [] } }));
});
