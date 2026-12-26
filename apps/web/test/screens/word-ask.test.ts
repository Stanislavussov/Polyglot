/** Spec — a question about one saved word: its card, the mentor's answers, the word's history. */
import { it } from "vitest";
import { expectStory, OFFLINE, openScreen, Refusal } from "./screen";

it("asks the mentor about the word", async () => {
  const screen = await openScreen("ask", "/dictionary/ask/?id=1", {
    answers: { "POST /dictionary/1/mentor": OFFLINE },
  });
  await screen.press("web.ask.starterExplain");
  screen.answer({ "POST /dictionary/1/mentor": { question: "q1", answer: "<p>a1</p>" } });
  await screen.press("web.ask.starterExplain");
  await screen.type("web.explore.questionPlaceholder", "And then?");
  await screen.press("web.ask.send");
  screen.answer({ "POST /dictionary/1/mentor": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.type("web.explore.questionPlaceholder", "More");
  await screen.press("web.ask.send");
  screen.answer({ "POST /dictionary/1/mentor": new Refusal(429, { code: "mentor_limit", limit: 5 }) });
  await screen.press("web.ask.send");
  screen.answer({ "POST /dictionary/1/mentor": new Refusal(403, { code: "feature_locked", feature: "mentor" }) });
  await screen.press("web.ask.send");
  expectStory(screen);
});

it("says when there is no such word", async () => {
  expectStory(await openScreen("ask", "/dictionary/ask/?id=x"));
  expectStory(await openScreen("ask", "/dictionary/ask/?id=9"));
});
