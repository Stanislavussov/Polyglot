/**
 * Spec — Rules: the list with what is due, a topic of the reference, a lesson from the text to the learner's own words,
 * and a topic that came back.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, OFFLINE, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const lesson = plain["GET /rules/lesson"];
const choice = (id: string) => ({
  kind: "choose",
  id,
  reason: "",
  prompt: `${id} ___ here`,
  answer: "right",
  wrong: ["wrong", "never"],
  hash: "x",
});
const short = { ...lesson, exercises: ["one", "two", "three", "four", "five", "six"].map(choice) };
const open = (address = "/learn/rules/", answers: Answers = {}) => openScreen("rules", address, { answers });
/** Two answers of one tap are one: the page waits between them. */
const answer = async (screen: Screen, option: string) => {
  await screen.wait(400);
  await screen.press(option);
  await screen.wait(400);
  await screen.press("web.rules.next");
};

it("lists what is due and opens the topics", async () => {
  const screen = await open("/learn/rules/", { "GET /rules": { ...plain["GET /rules"], languages: ["en", "de"] } });
  await screen.press("Deutsch");
  await screen.act("the first topic", () => (document.querySelector("a[href*='topic=']") as HTMLElement).click());
  await screen.act("back", async () => {
    window.history.back();
    await Promise.resolve();
  });
  await screen.wait(100);
  screen.answer({ "GET /rules/topic": new Refusal(500) });
  await screen.act("a topic that fails", () => (document.querySelector("a[href*='topic=']") as HTMLElement).click());
  await screen.press("web.common.retry");
  expectStory(screen);
});

it("takes a lesson from its text to the end, with the missed ones once more", async () => {
  const screen = await open(`/learn/rules/?lesson=${lesson.id}`, { "GET /rules/lesson": short });
  for (const { answer: right } of lesson.notice.questions) await answer(screen, right);
  await screen.press("web.rules.try");
  await answer(screen, "right");
  await screen.wait(400);
  await screen.press("wrong");
  await screen.press("web.rules.mine");
  await screen.wait(400);
  await screen.press("web.rules.next");
  await answer(screen, "never");
  screen.answer({ "POST /report": OFFLINE });
  await screen.wait(400);
  await screen.press("right");
  await screen.press("web.rules.wrong");
  await screen.wait(400);
  await screen.press("web.rules.next");
  await answer(screen, "right");
  await answer(screen, "right");
  await answer(screen, "right");
  await screen.act("write", () => {
    const box = document.querySelector("textarea") as HTMLTextAreaElement;
    box.value = "I was reading";
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await screen.press("web.rules.ready");
  await screen.press("web.rules.next");
  await screen.press("web.rules.checkText");
  await screen.key("Escape");
  await screen.wait(500);
  await screen.press("web.rules.next");
  expectStory(screen);
});

it("goes on with a lesson begun before, and with a topic that came back", async () => {
  const begun = { ...short, part: 2, answers: { one: "wrong", two: "right", three: "right", four: "right" } };
  const screen = await open(`/learn/rules/?lesson=${lesson.id}`, {
    "GET /rules/lesson": begun,
    "GET /rules": { ...plain["GET /rules"], next: null },
  });
  await answer(screen, "right");
  await answer(screen, "right");
  await answer(screen, "right");
  await screen.press("web.rules.skip");
  await screen.press("web.rules.next");
  expectStory(screen);
  const back = { ...plain["GET /rules/return"], exercises: ["one", "two"].map(choice) };
  const returned = await open(`/learn/rules/?back=${back.topicId}`, { "GET /rules/return": back });
  await returned.wait(400);
  await returned.press("wrong");
  await returned.press("web.rules.mine");
  await returned.wait(400);
  await returned.press("web.rules.next");
  await answer(returned, "right");
  await returned.press("web.rules.today");
  expectStory(returned);
  const offline = await open(`/learn/rules/?back=${back.topicId}`, {
    "GET /rules/return": back,
    "POST /rules/return": OFFLINE,
  });
  await answer(offline, "right");
  await answer(offline, "right");
  offline.answer({ "GET /rules": OFFLINE });
  await offline.press("web.rules.next");
  expectStory(offline);
});
