/**
 * Spec — the learner's own monster: parts and ready ones are tried, each change can be taken back, and one Save keeps it
 * with the nickname.
 */
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, OFFLINE, openScreen, Refusal } from "./screen";

const me = fixtures(false, "en")["GET /me"];
const open = (answers: Answers = {}) => openScreen("monster", "/monster/", { answers });
const kept = (profile: object) => profile;

it("makes a first monster and names it", async () => {
  const screen = await open({ "PATCH /profile": new Refusal(409, { code: "nickname_taken" }) });
  await screen.press("web.monster.save");
  await screen.type("web.monster.nickname", "Wolf");
  await screen.press("web.monster.save");
  screen.answer({ "PATCH /profile": OFFLINE });
  await screen.press("web.monster.save");
  screen.answer({ "PATCH /profile": kept });
  await screen.press("web.monster.random");
  await screen.press("web.monster.save");
  await screen.press("web.monster.undo");
  expectStory(screen);
});

it("changes a part, takes a ready one, and goes back to the usual", async () => {
  const profile = { nickname: "Wolf", monster: { ...DEFAULT_MONSTER, ears: "bunny" } };
  const screen = await open({ "GET /me": { ...me, profile }, "PATCH /profile": kept });
  await screen.press("web.monster.group.face");
  await screen.press("web.monster.part.nose");
  await screen.press("web.monster.option(n=3)");
  await screen.press("web.monster.take(n=2)");
  await screen.press("web.monster.more");
  await screen.press("web.monster.default");
  await screen.press("web.monster.undo");
  await screen.press("web.monster.undo");
  await screen.press("web.monster.undo");
  await screen.press("web.monster.option(n=2)");
  await screen.press("web.monster.save");
  expectStory(screen);
});
