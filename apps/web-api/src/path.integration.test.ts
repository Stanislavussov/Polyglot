/**
 * The level test on the site (Task 100), through the real routes against Postgres:
 * - the Path is kept to testers and the admin: for anyone else every route is refused and the start page offers nothing;
 * - the server never says which option is right; the last answer stores the result, and sent again stores nothing more;
 * - the real level is its own fact: the goal level in the settings stays as it was;
 * - a language the learner does not learn, and answers that fit no test, are refused;
 * - after the test there is a plan: a goal, things for today and steps, and what the learner ticks is kept;
 * - the learner chooses the Path or studies without it, and can change their mind: without it no level is asked;
 * - the learner says what they want to get better at, in our words or their own, and any device knows it;
 * - a saved word is not yet a learned one: the game opened from the plan asks it, and a right answer counts today;
 * - what was practised on other days gives way to what was not; what is practised today changes nothing today;
 * - after some days of study the AI looks at the progress once, whatever pages ask; from the next day the plan says what it
 *   found and is changed by it, until the learner wants it as it was; without the AI the plan stays whole;
 * - a day begun on one device goes on and ends on another, and is put away on both;
 * - the bot shows the result taken on the site: one set of rules, one result.
 */
import {
  getLang,
  learningPathRepository,
  momentumRepository,
  placementRepository,
  productEventRepository,
  userRepository,
  vocabularyRepository,
} from "@polyglot/adapter-db";
import { type AIPort, placementSummary } from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { callbackQueryUpdate } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

async function setUp(audience: "admin" | "tester" | "product", ai?: Partial<AIPort>) {
  const web = await createWebHarness(ai ? { ai } : {});
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["en", "de"] });
  await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST" | "PUT", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  return { web, telegramId, userId, call };
}

describe("web level test", () => {
  it("is closed to a learner", async () => {
    const { call, userId } = await setUp("product");
    expect(await call("GET", "/api/path")).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect((await call("POST", "/api/path/level", { lang: "en", answers: "new" })).status).toBe(403);
    expect((await call("PUT", "/api/path/choice", { on: true })).status).toBe(403);
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: false, access: { path: "off" } });
    expect(await placementRepository.latest(userId)).toEqual([]);
  });

  it.each(["tester", "admin"] as const)("is taken by a %s, and its result is the same in the bot", async (audience) => {
    const { web, telegramId, call, userId } = await setUp(audience);
    const goals = await userRepository.getLanguageLevels(userId);
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: true });

    const first = await call("POST", "/api/path/level", { lang: "en", answers: "" });
    expect(first).toMatchObject({ status: 200, body: { status: "ask" } });
    const { questions } = first.body as { questions: object[] };
    expect(questions).toHaveLength(6);
    for (const question of questions) expect(Object.keys(question).sort()).toEqual(["id", "options", "sentence"]);

    const range = { from: null, to: "A1" } as const;
    const lang = (await userRepository.getSettings(userId))?.interfaceLang === "ru" ? "ru" : "en";
    const summary = placementSummary(range, lang);
    for (let sent = 0; sent < 2; sent++) {
      const last = await call("POST", "/api/path/level", { lang: "en", answers: "xxxxxxxxxxxx" });
      expect(last).toEqual({ status: 200, body: { status: "done", ...summary } });
    }
    const [stored] = await placementRepository.latest(userId);
    expect(stored).toMatchObject({ lang: "en", ...range, answers: "xxxxxxxxxxxx" });
    expect(stored?.missed).toHaveLength(12);

    expect((await call("GET", "/api/path")).body).toMatchObject({
      languages: [
        { lang: "en", level: summary, opensAt: null, plan: { level: "A1", minutes: 30 } },
        { lang: "de", level: null, opensAt: null, plan: null },
      ],
    });
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: false });
    expect(await userRepository.getLanguageLevels(userId)).toEqual(goals);

    await web.bot.dispatch(
      callbackQueryUpdate({ chatId: telegramId, fromId: telegramId, messageId: 1, data: "lvt:en" }),
    );
    const shown = web.bot.sent.find((sent) => sent.method === "editMessageText");
    expect(String(shown?.payload.text)).toContain(summary.title);
  });

  it("leads on from the result: goal, day and steps, kept by language", async () => {
    const { call, userId } = await setUp("admin");
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    await userRepository.setLanguageLevel(userId, "en", "B1");
    type Path = {
      languages: {
        plan: { goal: string; minutes: number; tasks: object[]; steps: { id: string; done: boolean }[] } | null;
      }[];
    };
    const plan = async () => ((await call("GET", "/api/path?tz=Europe/Prague")).body as Path).languages[0]?.plan;
    expect(await plan()).toMatchObject({
      goal: "B1",
      tasks: [
        { id: "words", done: false, target: 5 },
        { id: "learn", done: false, target: 5 },
        { id: "practice", done: false },
      ],
    });

    const saved = await call("PUT", "/api/path?tz=Europe/Prague", {
      lang: "en",
      steps: ["A1-1"],
      practicedToday: true,
    });
    expect(saved.status).toBe(200);
    await call("PUT", "/api/path?tz=Europe/Prague", { lang: "en", minutes: 60 });
    const after = await plan();
    expect(after).toMatchObject({
      minutes: 60,
      tasks: [
        { id: "words", target: 7 },
        { id: "learn", target: 7 },
        { id: "practice", done: true },
      ],
    });
    expect(after?.steps.filter(({ done }) => done).map(({ id }) => id)).toEqual(["A1-1"]);

    for (const payload of [
      { lang: "fr", minutes: 30 },
      { lang: "en", minutes: 25 },
      { lang: "en", steps: ["Z9-1"] },
    ]) {
      expect((await call("PUT", "/api/path", payload)).status).toBe(400);
    }
  });

  it("is begun on one device and finished on another", async () => {
    const { web, call: phone, telegramId } = await setUp("tester");
    await phone("POST", "/api/path/level", { lang: "en", answers: "new" });
    const { cookie } = await web.login(telegramId);
    const computer = (method: "GET" | "PUT", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
    const plan = async (device: typeof computer) =>
      ((await device("GET", "/api/path")).body as { languages: { plan: { tasks: { id: string }[] } }[] }).languages[0]
        ?.plan;

    expect(await plan(computer)).toMatchObject({ started: false });
    await phone("PUT", "/api/path", { lang: "en", started: true });
    expect(await plan(computer)).toMatchObject({ started: true });
    await computer("PUT", "/api/path", { lang: "en", practicedToday: true });
    const onPhone = await plan(phone);
    expect(onPhone).toMatchObject({ started: true });
    expect(onPhone?.tasks.find(({ id }) => id === "practice")).toMatchObject({ done: true });

    await computer("PUT", "/api/path", { lang: "en", started: false });
    expect(await plan(phone)).toMatchObject({ started: false });
  });

  it("is chosen or put away, and what was done on it stays", async () => {
    const { call } = await setUp("tester");
    const choose = async (on: unknown) => (await call("PUT", "/api/path/choice", { on })).status;
    const me = async () => (await call("GET", "/api/me")).body;
    expect(await me()).toMatchObject({ learnsByPath: null, firstSteps: { levelTested: false, planBegun: false } });

    expect(await choose(false)).toBe(204);
    expect(await me()).toMatchObject({
      learnsByPath: false,
      offersLevelTest: false,
      firstSteps: { levelTested: null, planBegun: true },
    });

    expect(await choose(true)).toBe(204);
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    await choose(false);
    await choose(true);
    expect(await me()).toMatchObject({ learnsByPath: true, firstSteps: { levelTested: true, planBegun: true } });
    expect(await choose("yes")).toBe(400);
  });

  it("asks to learn what was saved, in a game that starts with it", async () => {
    const { call, userId } = await setUp("tester");
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const learn = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { plan: { tasks: { id: string }[] } | null }[];
      };
      return languages[0]?.plan?.tasks.find(({ id }) => id === "learn");
    };
    expect(await learn()).toMatchObject({ done: false, count: 0, target: 5 });

    const ids: number[] = [];
    for (const [original, text] of [
      ["window", "окно"],
      ["garden", "сад"],
    ] as const) {
      const entry = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: getLang("en")!.id,
        inputType: "word",
        translations: [{ targetLangId: getLang("ru")!.id, text, details: { synonyms: [], examples: [] } }],
      });
      ids.push(entry.id);
    }
    expect(await learn()).toMatchObject({ done: false, count: 0, target: 2 });

    const dealt = async (game: "feed" | "snake") => {
      const { body } = await call("POST", `/api/games/${game}`, { language: "en", learn: true, seen: ids });
      return (body as { game: { items: { entryId: number | null }[] } }).game.items.flatMap(
        ({ entryId }) => entryId ?? [],
      );
    };
    expect((await dealt("feed")).toSorted()).toEqual(ids);
    expect((await dealt("snake")).toSorted()).toEqual(ids);

    await call("POST", `/api/games/feed/words/${ids[0]}`, { result: "missed" });
    expect(await learn()).toMatchObject({ count: 0 });
    await call("POST", `/api/games/feed/words/${ids[0]}`, { result: "fed", practice: true });
    expect(await learn()).toMatchObject({ done: false, count: 1 });
    await call("POST", `/api/games/snake/words/${ids[1]}`, { result: "solved" });
    expect(await learn()).toMatchObject({ done: true, count: 2, target: 2 });
  });

  it("offers for practice what was left aside, the same all day", async () => {
    const { call, userId } = await setUp("tester");
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const practice = async () =>
      ((await call("GET", "/api/path")).body as { languages: { plan: { practice: string[] } | null }[] }).languages[0]
        ?.plan?.practice;
    const opened = (context: string, at: Date) =>
      productEventRepository.record({ userId, event: "practice.opened", context, at });
    expect(await practice()).toEqual(["expressions", "mentor"]);
    await opened("expressions", new Date(Date.now() - 2 * 24 * 60 * 60 * 1000));
    expect(await practice()).toEqual(["mentor", "expressions"]);
    await opened("mentor", new Date());
    expect(await practice()).toEqual(["mentor", "expressions"]);
  });

  const DAY_MS = 24 * 60 * 60 * 1000;
  const ago = (days: number) => new Date(Date.now() - days * DAY_MS);
  const studiedOn = (userId: number, days: number) =>
    momentumRepository.recordEvent({
      userId,
      kind: "review",
      weight: 1,
      occurredAt: ago(days),
      dedupeKey: `checkup-test:${userId}:${days}`,
    });
  type Checked = {
    languages: {
      plan: { checkupDue: boolean; checkup: { day: string } | null; tasks: { id: string; target: number }[] } | null;
    }[];
  };

  it("looks at the progress once and changes the plan from the next day, unless the learner minds", async () => {
    const found = { good: "New words stay.", next: "Now use them in talk.", load: "lighter", focus: "mentor" };
    const generateObject = vi.fn().mockResolvedValue(found);
    const { call, userId } = await setUp("tester", { generateObject: generateObject as AIPort["generateObject"] });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const read = (res: { body: unknown }) => (res.body as Checked).languages[0]?.plan;
    const plan = async () => read(await call("GET", "/api/path?tz=UTC"));
    const words = (now: Awaited<ReturnType<typeof plan>>) => now?.tasks.find(({ id }) => id === "words")?.target;
    const look = () => call("POST", "/api/path/checkup?tz=UTC", { lang: "en" });

    expect((await look()).status).toBe(204);
    expect(generateObject).not.toHaveBeenCalled();
    for (const days of [1, 3, 5]) await studiedOn(userId, days);
    expect(await plan()).toMatchObject({ checkupDue: true, checkup: null });
    await Promise.all([look(), look()]);
    expect(generateObject).toHaveBeenCalledTimes(1);
    expect(await plan()).toMatchObject({ checkupDue: false, checkup: null });
    expect(words(await plan())).toBe(5);

    const [made] = await learningPathRepository.checkups(userId, ago(1));
    expect(made?.note).toMatchObject(found);
    // The day after, without waiting for it: the same look, made yesterday.
    const other = await setUp("tester");
    await other.call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const yesterday = ago(1).toISOString().slice(0, 10);
    await learningPathRepository.claimCheckup(other.userId, "en", yesterday, ago(1));
    await learningPathRepository.updateCheckup(other.userId, "en", yesterday, { note: made?.note ?? null });
    const next = read(await other.call("GET", "/api/path?tz=UTC"));
    expect(next?.checkup).toEqual({ day: yesterday, good: found.good, next: found.next, changed: true });
    expect(words(next)).toBe(3);

    const answer = { lang: "en", day: yesterday, answer: "kept" };
    const kept = read(await other.call("PUT", "/api/path/checkup?tz=UTC", answer));
    expect(kept?.checkup).toBeNull();
    expect(words(kept)).toBe(5);
    expect((await other.call("PUT", "/api/path/checkup", { ...answer, answer: "no" })).status).toBe(400);
  });

  it("keeps the plan whole when the AI fails, and tries once a day", async () => {
    const generateObject = vi.fn().mockRejectedValue(new Error("no answer"));
    const { call, userId } = await setUp("tester", { generateObject });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    for (const days of [1, 3, 5]) await studiedOn(userId, days);
    for (let asked = 0; asked < 2; asked++) {
      expect((await call("POST", "/api/path/checkup?tz=UTC", { lang: "en" })).status).toBe(204);
    }
    expect(generateObject).toHaveBeenCalledTimes(1);
    expect((await call("GET", "/api/path?tz=UTC")).body).toMatchObject({
      languages: [{ plan: { checkupDue: false, checkup: null } }, {}],
    });

    const stranger = await setUp("product");
    expect((await stranger.call("POST", "/api/path/checkup", { lang: "en" })).status).toBe(403);
  });

  it("keeps the topics the learner named, for any device", async () => {
    const { call } = await setUp("tester");
    const topics = async () => ((await call("GET", "/api/me")).body as { learningTopics: string[] }).learningTopics;
    expect(await topics()).toEqual([]);
    const own = ["it", " Морская  биология ", "IT", "a", "b", "c", "d"];
    expect((await call("PUT", "/api/path/topics", { topics: own })).status).toBe(204);
    expect(await topics()).toEqual(["it", "Морская биология", "a", "b", "c"]);
    expect((await call("PUT", "/api/path/topics", { topics: "it" })).status).toBe(400);
    expect((await call("PUT", "/api/path/topics", { topics: [] })).status).toBe(204);
    expect(await topics()).toEqual([]);

    const stranger = await setUp("product");
    expect((await stranger.call("PUT", "/api/path/topics", { topics: ["it"] })).status).toBe(403);
  });

  it("refuses what is no test of this learner", async () => {
    const { call, userId } = await setUp("admin");
    for (const payload of [
      { lang: "fr", answers: "" },
      { lang: "en", answers: "9" },
      { lang: "en", answers: "xxxxxxxxxxxxx" },
      {},
    ]) {
      expect((await call("POST", "/api/path/level", payload)).status).toBe(400);
    }
    expect(await placementRepository.latest(userId)).toEqual([]);
  });
});
