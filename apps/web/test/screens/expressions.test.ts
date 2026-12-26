/** Spec — expressions as a learner has them: one at a time, never the ones just seen, heard and taken to the translator. */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal } from "./screen";

const open = (answers: Answers = {}) => openScreen("expressions", "/learn/expressions/", { answers });
const { expression } = fixtures(false, "en")["POST /expressions"];
const about = (over: object) => ({ expression: { ...expression, ...over } });

it("brings one after another and steers away from those already shown", async () => {
  let count = 0;
  const kinds = [
    { sourceKind: "folk" },
    { sourceKind: "film", sourceTitle: " Good Bye, Lenin! " },
    { sourceKind: "unheard" },
    { audio: null, translation: null },
  ];
  const screen = await open({
    "POST /expressions": () => about({ expression: `Ausdruck ${++count}`, ...kinds[count - 1] }),
  });
  for (let more = 0; more < 11; more += 1) await screen.press("web.learn.expr.more");
  expectStory(screen);
});

it("waits, fails, tries again and says that the day is used up", async () => {
  const late = new Late();
  const screen = await open({ "POST /expressions": late });
  screen.answer({ "POST /expressions": new Refusal(500) });
  await screen.act("the first comes", () => late.give(about({})));
  await screen.press("web.learn.expr.more");
  await screen.press("web.common.retry");
  screen.answer({
    "POST /expressions": new Refusal(429, {
      code: "limit",
      reason: "daily_ceiling",
      resetAt: "2026-12-06T00:00:00Z",
    }),
  });
  await screen.press("web.common.retry");
  expectStory(screen);
});

it("is heard, and asks for a plan where hearing needs one", async () => {
  const screen = await open({ "POST /expressions/audio": () => new Blob(["said"]) });
  await screen.press("web.audio.listen");
  screen.answer({ "POST /expressions": about({ audio: { access: "locked", token: "expression" } }) });
  await screen.press("web.learn.expr.more");
  await screen.press("web.audio.listen");
  expectStory(screen);
});
