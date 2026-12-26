/**
 * Spec — Words by topic: a set for a topic, each word saved, taken out again or all at once, and the same as a part of
 * the day's plan.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, openScreen, Refusal, type Screen } from "./screen";

const plain = fixtures(false, "en");
const learner = { ...plain["GET /me"], learnsByPath: true, learningTopics: ["it", "biology"] };
const [language, untested] = plain["GET /path"].languages;
if (!language.plan) throw new Error("the audit's plan is gone");
const { plan } = language;
const day = (count: number) => ({
  languages: [
    {
      ...language,
      plan: {
        ...plan,
        started: true,
        tasks: plan.tasks.map((task: { id: string; target: number }) =>
          task.id === "words" ? { ...task, count, done: count >= task.target } : task,
        ),
      },
    },
    untested,
  ],
});
const saves = {
  "POST /word-picker/items/1/save": { saved: 1, entryId: 11 },
  "POST /word-picker/items/3/save": { saved: 1, entryId: 13 },
  "POST /word-picker/runs/1/save-all": {
    saved: 3,
    entries: [
      { itemId: 1, entryId: 11 },
      { itemId: 2, entryId: 5 },
      { itemId: 3, entryId: 13 },
    ],
  },
  "DELETE /entries/5": {},
  "DELETE /entries/11": {},
  "POST /entries/5/restore": {},
  "POST /entries/11/restore": {},
};
const open = (answers: Answers = {}, address = "/learn/pick/", kept = {}) =>
  openScreen("pick", address, {
    answers: { "GET /me": learner, ...saves, ...answers },
    kept,
    whole: address.includes("path="),
  });
/** The card of a topic, by its place on the page. */
const topic = (screen: Screen, which: number) =>
  screen.act(`topic ${which}`, () =>
    (document.querySelectorAll("main li > button.card")[which] as HTMLElement).click(),
  );

it("offers topics, picks a set and saves from it", async () => {
  const screen = await open({ "GET /me": { ...learner, learningTopics: [] } });
  await screen.press("web.learn.pick.otherTopics");
  await topic(screen, 0);
  await screen.press("web.translate.save", 0);
  await screen.press("web.translate.removeFromDictionary", 1);
  await screen.press("web.translate.removeFromDictionary", 0);
  await screen.press("web.translate.save", 0);
  screen.answer({ "POST /word-picker/items/3/save": new Refusal(500) });
  await screen.press("web.translate.save", 1);
  await screen.press("web.learn.pick.saveAll");
  await screen.press("web.learn.pick.otherTopics");
  expectStory(screen);
});

it("says why there is no set", async () => {
  const screen = await open();
  screen.answer({
    "POST /word-picker/sets": { status: "empty", others: plain["GET /word-picker/presets"].presets.slice(0, 2) },
  });
  await topic(screen, 0);
  for (const refusal of [
    new Refusal(429, { code: "limit", reason: "daily_ceiling", resetAt: "2026-12-06T00:00:00Z" }),
    new Refusal(404, { code: "preset_gone" }),
    new Refusal(500),
  ]) {
    screen.answer({ "POST /word-picker/sets": refusal });
    await topic(screen, 1);
  }
  expectStory(screen);
  const none = await open({ "GET /word-picker/presets": { presets: [], noLanguage: true } });
  expectStory(none);
  const failed = await open({ "GET /word-picker/presets": new Refusal(500) });
  expectStory(failed);
});

it("is the words of the day, until there are enough", async () => {
  const address = "/learn/pick/?path=en.words";
  const screen = await open({ "GET /path": day(0) }, address);
  await screen.press("web.learn.pick.otherTopics");
  await topic(screen, 0);
  screen.answer({ "GET /path": day(3) });
  await screen.press("web.learn.pick.saveAll");
  await screen.wait(500);
  await screen.press("web.learn.pick.more", 0);
  await screen.press("web.translate.save", 0);
  screen.answer({ "GET /path": day(5) });
  await screen.press("web.translate.save", 0);
  await screen.wait(500);
  expectStory(screen);
  const again = await open({ "GET /path": day(3) }, address, { ...localStorage });
  expectStory(again);
});

it("offers the step of a short route first", async () => {
  const short = { days: 7, day: 2, over: false, practised: [] };
  const tasks = plan.tasks.filter(({ id }: { id: string }) => id !== "practice");
  const route = { languages: [{ ...language, plan: { ...plan, short, tasks } }, untested] };
  const screen = await open({ "GET /path": route }, "/learn/pick/?path=en.words");
  await screen.press("web.learn.pick.otherTopics", 0);
  expectStory(screen);
  const again = await open({ "GET /path": route }, "/learn/pick/?path=en.words");
  await again.act("the step", () => (document.querySelector("main button.card") as HTMLElement).click());
  expectStory(again);
});
