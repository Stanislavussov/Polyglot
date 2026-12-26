/**
 * Spec — My mistakes: the list by where they were made, and the ones that are due said again right.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const list = plain["GET /mistakes"];
const due = { ...plain["GET /mistakes/due"], items: list.items };
const open = (address = "/learn/mistakes/", answers: Answers = {}) => openScreen("mistakes", address, { answers });

it("filters the list and brings more of it", async () => {
  const screen = await open();
  await screen.press("web.mistakes.sourceTalk");
  await screen.press("web.mistakes.fixed");
  screen.answer({ "GET /mistakes": { ...list, items: [{ ...list.items[0], id: 9 }], nextOffset: null } });
  await screen.press("web.mistakes.more");
  screen.answer({ "GET /mistakes": { ...list, items: [], nextOffset: null, dueCount: 0, categories: [] } });
  await screen.press("web.mistakes.sourceAll");
  screen.answer({ "GET /mistakes": new Refusal(500) });
  await screen.press("web.mistakes.sourceGrammar");
  expectStory(screen);
});

it("practises what is due, and reads the list again after an answer", async () => {
  const screen = await open("/learn/mistakes/", { "GET /mistakes/due": due });
  await screen.press("web.mistakes.practice");
  await screen.press("web.mistakes.backToList");
  await screen.press("web.mistakes.practice");
  await screen.press("web.mistakes.card.show");
  screen.answer({ "POST /mistakes/1/answer": new Refusal(500), "POST /mistakes/5/answer": new Refusal(500) });
  await screen.press("web.mistakes.card.knew");
  screen.answer({ "POST /mistakes/1/answer": { resolved: true }, "POST /mistakes/5/answer": { resolved: true } });
  await screen.press("web.mistakes.card.knew");
  await screen.wait(1300);
  await screen.press("web.mistakes.card.show");
  screen.answer({ "POST /mistakes/2/answer": { resolved: false } });
  await screen.press("web.mistakes.card.didnt");
  await screen.press("web.mistakes.backToList");
  expectStory(screen);
});

it("opens ready to practise, and says when it cannot", async () => {
  const ready = await open("/learn/mistakes/?practice=1", { "GET /mistakes/due": due });
  expectStory(ready);
  const refused = await open("/learn/mistakes/?practice=1", { "GET /mistakes/due": new Refusal(500) });
  expectStory(refused);
  const nothing = await open("/learn/mistakes/?practice=1", {
    "GET /mistakes": { ...list, items: [], dueCount: 0, totals: { open: 0, resolved: 0 } },
  });
  expectStory(nothing);
  const locked = await open("/learn/mistakes/", { "GET /mistakes": new Refusal(403, { code: "feature_locked" }) });
  expectStory(locked);
});
