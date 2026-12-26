/**
 * Spec — Review as a learner has it: a card turned over and answered, an answer that did not arrive, and the words of one
 * day studied again from the history of the climb. The rules of the deck are tested in `client/review.test.ts`.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, OFFLINE, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const { card, dueCount } = plain["GET /review/next"];
const dealt = (entryId: number, headword: string) => ({
  card: { ...card, entryId, front: { ...card.front, headword } },
  dueCount: dueCount - 1,
});
const open = (answers: Answers = {}, search = "") => openScreen("review", `/review/${search}`, { answers });

it("turns a card and answers it, and says when an answer did not arrive", async () => {
  const next = { ...dealt(2, "Katze"), stageUp: "learning" };
  const screen = await open({ "POST /review/1": next, "POST /review/2": new Refusal(500) });
  await screen.press("web.review.reveal");
  await screen.key("3");
  await screen.wait(1000);
  await screen.press("web.review.reveal");
  await screen.key("1");
  await screen.wait(1000);
  screen.answer({ "GET /review/next": dealt(3, "Baum") });
  if (screen.has("web.common.retry")) await screen.press("web.common.retry");
  expectStory(screen);
});

it("studies the words of one day again, in one language", async () => {
  const none = { card: null, dueCount: 0 };
  const screen = await open({ "GET /review/next": none }, "?day=2026-12-04&lang=de");
  expectStory(screen);
  const failing = await open({ "GET /review/next": new Refusal(500) }, "?day=2026-12-04&lang=de");
  failing.answer({ "GET /review/next": plain["GET /review/next"] });
  await failing.press("web.common.retry");
  expectStory(failing);
  expectStory(await open({ "GET /review/next": OFFLINE }));
});
