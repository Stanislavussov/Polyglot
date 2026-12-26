/**
 * Spec — the Path: the way in (how to study, the level, the topics, the plan), the plan of the day, a skill played as a
 * scene, the bar that leads through the day over other pages, and what was done so far.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const learner = (more = {}) => ({
  ...plain["GET /me"],
  installOfferDue: false,
  learnsByPath: true,
  ...more,
});
const [language, untested] = plain["GET /path"].languages;
if (!language.plan) throw new Error("the audit's plan is gone");
const { plan } = language;
const skill: string = plan.stages[1].skills[0].id;
const withPlan = (more = {}) => ({ languages: [{ ...language, plan: { ...plan, ...more } }, untested] });
const allDone = plan.tasks.map((task: { target: number }) => ({ ...task, done: true, count: task.target }));

const open = (answers: Answers = {}, address = "/path/", kept = {}) =>
  openScreen("path", address, { answers: { "GET /me": learner(), ...answers }, kept });
/** The question's own options must have stood for a moment: a double tap does not answer two. */
const answerTest = async (screen: Screen, times: number) => {
  for (let i = 0; i < times; i++) {
    await screen.wait(400);
    await screen.press(i === 2 ? "web.path.level.dontKnow" : "habe");
  }
};

it("leads a newcomer from the choice to the first plan", async () => {
  const screen = await open({
    "GET /me": learner({ learnsByPath: null }),
    "GET /path": { languages: [untested] },
  });
  screen.answer({ "GET /me": learner() });
  await screen.press("web.learn.hub.path.title");
  await screen.press("web.path.level.title");
  await answerTest(screen, 3);
  await screen.press("web.welcome.back");
  screen.answer({ "GET /path": { languages: [{ ...language, lang: "de" }] } });
  await answerTest(screen, 4);
  await screen.press("web.rules.next");
  await screen.press("web.path.topic.it");
  await screen.press("web.path.topic.business");
  await screen.press("web.path.topic.it");
  screen.answer({ "PUT /path/topics": new Refusal(500) });
  await screen.type("web.path.topics.own", "Pottery");
  await screen.press("web.friends.add");
  await screen.wait(500);
  await screen.press("web.path.result.next");
  expectStory(screen);
});

it("takes a refused choice back, and studies freely when asked", async () => {
  const screen = await open({ "GET /me": learner({ learnsByPath: null }), "GET /path": { languages: [untested] } });
  screen.answer({ "PUT /path/choice": new Refusal(500) });
  await screen.press("web.path.choice.free");
  await screen.wait(500);
  screen.answer({ "PUT /path/choice": {}, "GET /me": learner({ learnsByPath: false }) });
  await screen.press("web.path.choice.free");
  screen.answer({ "GET /me": learner() });
  await screen.press("web.learn.hub.path.title");
  expectStory(screen);
});

it("starts from nothing, and says when it could not", async () => {
  const screen = await open({ "GET /path": { languages: [untested] } });
  screen.answer({ "POST /path/level": new Refusal(500) });
  await screen.press("web.path.level.beginner");
  screen.answer({
    "POST /path/level": { status: "done" },
    "GET /path": { languages: [{ ...language, lang: "de" }] },
  });
  await screen.press("web.path.level.beginner");
  expectStory(screen);
});

it("goes on with a level test that broke off", async () => {
  const screen = await open({ "GET /path": { languages: [untested] }, "POST /path/level": OFFLINE });
  await screen.press("web.path.level.title");
  screen.answer({ "POST /path/level": plain["POST /path/level"] });
  await screen.press("web.common.retry");
  await answerTest(screen, 2);
  // The sheet or the page closed: the same question waits.
  await screen.press("web.push.noticeClose");
  await screen.press("web.path.level.title");
  expectStory(screen);
});

it("shows the plan of the day and keeps what is changed in it", async () => {
  const screen = await open();
  await screen.press("web.path.advice.pace(n=10)");
  await screen.press("web.path.program(level=B2)");
  await screen.press("web.path.level.change");
  screen.answer({ "PUT /path": new Refusal(500) });
  await screen.press("web.path.minutesOption(n=60)");
  await screen.press("web.path.topics.mine");
  await screen.press("web.path.topics.choose");
  await screen.press("web.common.done");
  await screen.press("Deutsch");
  await screen.press("English");
  await screen.press("web.path.level.again");
  await screen.press("web.push.noticeClose");
  await screen.press("web.path.other");
  await screen.press("web.path.choice.free");
  expectStory(screen);
});

const SHORT = { days: 7, day: 1, over: false, practised: [] };

it("goes a short route: its length, its day, and what is chosen after it", async () => {
  const screen = await open();
  await screen.press("web.path.level.change");
  await screen.press("web.path.other");
  await screen.press("web.short.title");
  await screen.press("web.short.days(n=14)");
  await screen.press("web.path.result.next");
  await screen.wait(500);
  expectStory(screen);
  const practised = plan.stages[1].skills
    .slice(0, 2)
    .map(({ id, title }: { id: string; title: string }) => ({ id, title }));
  const over = await open({ "GET /path": withPlan({ short: { ...SHORT, day: 7, over: true, practised } }) });
  await over.press("web.short.again");
  await over.press("web.path.choice.title");
  await over.press("web.learn.hub.path.title");
  await over.wait(500);
  expectStory(over);
});

it("knows nothing of the Ascent where only a short route is open", async () => {
  const only = { ...plain["GET /me"].access, path: "off" };
  const steps = { "GET /me": learner({ access: only, learnsByPath: null, offersLevelTest: true }) };
  const screen = await openScreen("translate", "/", { answers: steps, whole: true });
  screen.answer({ "GET /me": learner({ access: only }) });
  await screen.press("web.path.start");
  await screen.wait(500);
  await screen.press("web.path.result.next");
  expectStory(screen);
  const over = await open({
    "GET /me": learner({ access: only }),
    "GET /path": withPlan({ short: { ...SHORT, day: 7, over: true } }),
  });
  await over.press("web.path.choice.free");
  expectStory(over);
});

it("shows every day of the climb, month by month", async () => {
  const history = (answers: Answers = {}) =>
    openScreen("pathHistory", "/path/history/", { answers: { "GET /me": learner(), ...answers } });
  const screen = await history();
  await screen.press("web.path.history.repeated(n=4)");
  await screen.press("web.path.summary.month");
  await screen.press("web.path.history.earlier");
  expectStory(screen);
  const failing = await history({ "GET /path/history": new Refusal(500) });
  failing.answer({ "GET /path/history": { month: "2026-12", earlier: null, days: [] } });
  await failing.press("web.common.retry");
  expectStory(failing);
  const locked = { ...plain["GET /me"].access, path: "locked", shortRoute: "locked" };
  expectStory(await history({ "GET /me": learner({ access: locked }) }));
});

it("climbs together with friends", async () => {
  const screen = await open();
  const [asks, ...others] = plain["GET /path/together"].companions;
  screen.answer({ "PUT /path/together/2": new Refusal(409) });
  await screen.press("web.climb.join: Brave Crab");
  await screen.wait(3000);
  const joined = { ...asks, state: "together", climb: others[0].climb };
  screen.answer({ "PUT /path/together/2": { companions: [joined, ...others] } });
  await screen.press("web.climb.join: Brave Crab");
  await screen.press("web.climb.invite");
  await screen.press("web.climb.ask: Calm Bear");
  await screen.press("web.dictionary.close");
  await screen.wait(500);
  expectStory(screen);
  const quiet = await open({
    "GET /path/together": new Refusal(500),
    "GET /path/together/friends": new Refusal(500),
    "POST /path/together/link": new Refusal(500),
  });
  expectStory(quiet);
  const alone = await open({
    "GET /path/together": { companions: [] },
    "GET /path/together/friends": new Refusal(500),
    "POST /path/together/link": new Refusal(500),
  });
  await alone.press("web.climb.title");
  await alone.press("web.climb.invite");
  expectStory(alone);
  const declined = await open();
  declined.answer({ "PUT /path/together/2": { companions: others } });
  await declined.press("web.friends.decline: Brave Crab");
  expectStory(declined);
});

it("asks for the summary that is due once, and says the plan could not be read", async () => {
  const advised = await open({
    "GET /path": withPlan({ summariesDue: ["week"], advice: null }),
    "POST /path/advice": withPlan({ summariesDue: ["week"] }),
  });
  await advised.wait(500);
  expectStory(advised);
  const failing = await open({ "GET /path": new Refusal(500) });
  failing.answer({ "GET /path": plain["GET /path"], "GET /progress": new Refusal(500) });
  await failing.press("web.common.retry");
  expectStory(failing);
  const none = await open({ "GET /path": { languages: [] }, "GET /progress": { enabled: false } });
  expectStory(none);
  const done = await open({ "GET /path": withPlan({ tasks: allDone }) });
  expectStory(done);
  const closed = await openScreen("progress", "/progress/", {
    answers: { "GET /me": learner({ access: { path: "off" } }), "GET /rewards": new Refusal(500) },
  });
  closed.answer({ "GET /rewards": plain["GET /rewards"] });
  await closed.press("web.common.retry");
  expectStory(closed);
});

it("plays a skill as a scene", async () => {
  const screen = await open({}, `/path/?lang=en&skill=${skill}`);
  await screen.press("web.path.stepDone");
  const late = new Late();
  screen.answer({ "POST /path/scene": late });
  await screen.press("web.path.start");
  await screen.act("the other one speaks", () => late.give(plain["POST /path/scene"]({ lines: [] })));
  screen.answer({ "POST /path/scene": plain["POST /path/scene"] });
  await screen.press("web.games.reveal");
  await screen.type("web.path.scene.answer(language=English)", "The heating is not work");
  await screen.press("web.explore.send");
  await screen.press("web.path.scene.hint");
  await screen.press("web.translate.save", 0);
  screen.answer({ "POST /path/words": new Refusal(500), "POST /path/scene": new Refusal(500) });
  await screen.press("web.translate.save", 0);
  await screen.type("web.path.scene.answer(language=English)", "Can I move?");
  await screen.press("web.explore.send");
  screen.answer({ "POST /path/scene": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("web.explore.send");
  screen.answer({ "POST /path/scene": plain["POST /path/scene"] });
  await screen.press("web.explore.send");
  await screen.type("web.path.scene.answer(language=English)", "Thank you");
  await screen.press("web.explore.send");
  expectStory(screen);
  await screen.press("web.path.scene.next");
  expectStory(screen);
});

it("goes on with the scene left before, and tells what was finished without the learner", async () => {
  const played = {
    of: `en/${skill}`,
    lines: [
      { role: "assistant", content: "Hello", meaning: "Привет" },
      { role: "user", content: "Hi", better: null, got: [0, 1, 2] },
    ],
    aims: ["Hi", "Hi", "Hi"],
    hints: [],
    words: [],
    untold: true,
  };
  const screen = await open({}, `/path/?lang=en&skill=${skill}`, { "web.path.scene": JSON.stringify(played) });
  screen.answer({ "POST /path/scene": new Refusal(403, { code: "feature_locked", feature: "mentor" }) });
  await screen.press("web.path.scene.again");
  await screen.wait(500);
  expectStory(screen);
});

it("leads through the day over another page", async () => {
  const started = withPlan({ started: true });
  const screen = await openScreen("review", "/review/?path=en.review", {
    answers: { "GET /me": learner(), "GET /path": withPlan(), "GET /review/session": { items: [] } },
    whole: true,
  });
  expectStory(screen);
  const later = await openScreen("dictionary", "/dictionary/", {
    answers: { "GET /me": learner(), "GET /path": started },
    whole: true,
  });
  await later.press("web.push.noticeClose");
  expectStory(later);
  const refused = await openScreen("dictionary", "/dictionary/", {
    answers: { "GET /me": learner(), "GET /path": started, "PUT /path": new Refusal(500) },
    whole: true,
  });
  await refused.press("web.push.noticeClose");
  await refused.wait(500);
  expectStory(refused);
});

it("offers the first steps on the start page", async () => {
  const steps = { setupDone: false, picked: false, levelTested: false, planBegun: false };
  const screen = await openScreen("translate", "/", {
    answers: { "GET /me": learner({ learnsByPath: null, firstSteps: steps }), "GET /path": { languages: [untested] } },
  });
  await screen.press("web.firstSteps.title");
  await screen.press("web.firstSteps.plan");
  await screen.press("web.path.choice.free");
  await screen.press("web.firstSteps.title");
  await screen.press("web.install.never");
  expectStory(screen);
  const offered = await openScreen("translate", "/", {
    answers: { "GET /me": learner({ offersLevelTest: true }) },
  });
  await offered.press("web.push.noticeClose");
  expectStory(offered);
  const accepted = await openScreen("translate", "/", {
    answers: { "GET /me": learner({ offersLevelTest: true, learnsByPath: false }) },
  });
  await accepted.press("web.firstSteps.plan");
  expectStory(accepted);
});
