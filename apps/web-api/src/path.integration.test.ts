/**
 * The level test on the site (Task 100), through the real routes against Postgres:
 * - the Ascent is kept to testers and the admin; everyone has the short routes: the level, the plan of a route, its day and
 *   its history, counted as a feature of their own, while the summaries, the climb with friends and the way back to the
 *   Ascent are refused; with the short routes switched off as well every route is refused and the start page offers nothing;
 * - the server never says which option is right; the last answer stores the result, and sent again stores nothing more;
 * - the real level is its own fact: the goal level in the settings stays as it was;
 * - the learner may name their own level instead, any day: the plan follows it, the goal stays, the test stays open;
 * - a language the learner does not learn, and answers that fit no test, are refused;
 * - after the test there is a plan: a goal, things for today and the skills of the level by stage, in the interface
 *   language; a skill ticked is kept beside those of other levels, and the steps ticked before the skills still count;
 * - a skill is played as a scene: the other person speaks first, an aim counts only by the learner's own words, each
 *   answer is one use of the mentor, and a model that fails costs nothing;
 * - a word of the scene goes to the dictionary as a card;
 * - the learner chooses the Path or studies without it, and can change their mind: without it no level is asked;
 * - the learner says what they want to get better at, in our words or their own, and any device knows it;
 * - a saved word is still to be learnt: the day counts it once it is recalled, and its cards come from what is unlearnt;
 * - the words of a day are those of its plan's language: its cards, its games and its counts leave the others out;
 * - the cards of "repeat words" are the words that task counts: every answer moves it on, a new word that is due as well is not dealt;
 * - the word games move the same day as the cards: a word of the learner's own answered in one is repeated or learnt, a
 *   miss of a word to repeat included, a miss of a word to learn not; a ready-made word is neither. A description the
 *   monster did not guess repeats nothing: that word is still due. Opened to learn, the game about recognising a word
 *   ("Feed the monster") deals what is unlearnt first, however large the dictionary is;
 * - now and then the model looks at how it goes, not before seven days of study by the plan, then once a week however often it
 *   is asked, and what it puts first comes first; what was said too early is not shown; when it fails the plan stands,
 *   and it is not asked again the same day; once a month it sums up the month beside it;
 * - the learner's words to themselves are kept by language, cut to a few lines, and taken away when emptied;
 * - the history of the climb keeps what was done, day by day: the level found, the words by name, a scene with the learner's
 *   own words and its talk, a tick made by hand while it stands, the summaries; nobody else's, and nothing for a wrong month;
 * - a short route of 7, 14 or 30 days goes over the steps of the Ascent: a day missed takes nothing away, another length
 *   half-way keeps the days walked, it ends with its last day done and tells what was practised, and what was ticked stays
 *   when the learner goes on to the Ascent; its days are those of its own language; whoever is only starting takes it
 *   without a test;
 * - a day begun on one device goes on and ends on another, and is put away on both;
 * - the bot shows the result taken on the site: one set of rules, one result.
 */
import {
  getDb,
  languageRepository,
  learningPathRepository,
  momentumRepository,
  pathJournal,
  placementRepository,
  planFeatureAccessRepository,
  productEvents,
  userRepository,
  vocabularyRepository,
  wordReviewLog,
  wordReviewRepository,
} from "@polyglot/adapter-db";
import {
  type AIPort,
  adviceSchema,
  createFeatureAccess,
  type FeedSession,
  monthSchema,
  type PathHistory,
  placementSummary,
  sceneTurnSchema,
  withSwitches,
} from "@polyglot/core";
import { describe, expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { callbackQueryUpdate, type HarnessOptions } from "../../bot/src/test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { deterministicTranslateAi } from "../../bot/src/test-helpers/integration/translate-ai-mock.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

/** Stubbed: a real row would close them for every other test on this database. */
const withoutShortRoutes = (): HarnessOptions => ({
  settings: { getFeatureGroups: async () => withSwitches({}, { shortRoute: false }) },
});

async function setUp(audience: "admin" | "tester" | "product", options: HarnessOptions = {}) {
  const web = await createWebHarness(options);
  if (options.settings) {
    web.services.featureAccess = createFeatureAccess({
      settings: web.services.settings,
      planFeatureAccess: planFeatureAccessRepository,
      grants: { listOpenGrants: async () => [] },
      testAccounts: { isTestAccount: async () => false },
    });
  }
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs: ["en", "de"] });
  await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST" | "PUT", url: string, payload?: unknown) =>
    web.call(cookie, method, url, payload);
  return { web, telegramId, userId, call };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Recalled two days ago, due in `days`. */
async function seedKnownWord(userId: number, original: string, days: number, text = `слово ${original}`) {
  const [en, ru] = await Promise.all(["en", "ru"].map((code) => languageRepository.findByCode(code)));
  if (!en || !ru) throw new Error("Expected the seeded languages");
  const entry = await vocabularyRepository.create(userId, {
    original,
    sourceLangId: en.id,
    inputType: "word",
    translations: [{ targetLangId: ru.id, text, details: { synonyms: [], examples: [] } }],
  });
  const dueDate = new Date(Date.now() + days * DAY_MS);
  for (const { id } of entry.translations)
    await vocabularyRepository.updateSrsState(id, { easeFactor: 2.5, interval: 6, dueDate, reviewCount: 2 });
  await wordReviewRepository.logReview(userId, entry.id, "web", {
    rating: "good",
    at: new Date(Date.now() - 2 * DAY_MS),
  });
  return entry.id;
}

describe("web level test", () => {
  it("is closed to a learner once the short routes are switched off", async () => {
    const { call, userId } = await setUp("product", withoutShortRoutes());
    expect(await call("GET", "/api/path")).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    expect((await call("POST", "/api/path/level", { lang: "en", answers: "new" })).status).toBe(403);
    expect((await call("PUT", "/api/path/choice", { on: true })).status).toBe(403);
    expect((await call("POST", "/api/path/advice", { lang: "en" })).status).toBe(403);
    expect((await call("POST", "/api/path/scene", { lang: "en", skill: "A1.1.1", lines: [] })).status).toBe(403);
    expect((await call("GET", "/api/path/history")).status).toBe(403);
    expect((await call("GET", "/api/me")).body).toMatchObject({
      offersLevelTest: false,
      firstSteps: { levelTested: null, planBegun: null },
      access: { path: "off", shortRoute: "off" },
    });
    expect(await placementRepository.latest(userId)).toEqual([]);
  });

  it("opens a short route to everyone, and nothing of the Ascent beside it", async () => {
    const { call, userId } = await setUp("product");
    const me = async () => (await call("GET", "/api/me")).body;
    expect(await me()).toMatchObject({ offersLevelTest: true, access: { path: "off", shortRoute: "ok" } });

    expect((await call("PUT", "/api/path/choice", { on: true })).status).toBe(204);
    expect((await call("POST", "/api/path/level", { lang: "en", answers: "new" })).status).toBe(200);
    const walked = await call("PUT", "/api/path", { lang: "en", short: 7 });
    expect(walked).toMatchObject({
      status: 200,
      body: { languages: [{ lang: "en", plan: { level: "A1", short: { days: 7, day: 1, over: false } } }, {}] },
    });
    expect(await me()).toMatchObject({ offersLevelTest: false, learnsByPath: true });

    // Long enough on the way for the model to be asked, were this the Ascent.
    for (let ago = 1; ago < 10; ago++) {
      const occurredAt = new Date(Date.now() - ago * DAY_MS);
      await momentumRepository.recordEvent({ userId, kind: "review", weight: 1, occurredAt, dedupeKey: `s:${ago}` });
    }
    await getDb()
      .$client`update placement_results set created_at = now() - make_interval(days => 16) where user_id = ${userId}`;
    const due = async () =>
      ((await call("GET", "/api/path")).body as { languages: { plan: { summariesDue: string[] } }[] }).languages[0]!
        .plan.summariesDue;
    expect(await due()).toEqual([]);
    const locked = { status: 403, body: { code: "feature_locked", feature: "path" } };
    expect(await call("POST", "/api/path/advice", { lang: "en" })).toMatchObject(locked);
    expect(await call("GET", "/api/path/together")).toMatchObject(locked);
    expect(await call("PUT", "/api/path", { lang: "en", short: null })).toMatchObject(locked);
    expect((await call("GET", "/api/path/history")).status).toBe(200);
    const uses = async () =>
      (await getDb().select().from(productEvents))
        .filter((row) => row.userId === userId && row.event === "feature.run")
        .map(({ context }) => context);
    await vi.waitFor(async () => expect(await uses()).toEqual(["shortRoute"]));

    await userRepository.updateAudienceGroup(userId, "tester");
    expect(await due()).toContain("week");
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
        plan: {
          goal: string;
          minutes: number;
          tasks: object[];
          arrivals: { minutes: number; tasks: object[] }[];
          stages: { id: string; skills: { id: string; title: string; done: boolean }[] }[];
        } | null;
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
      skill: { id: "A1.2.1", done: true },
      practicedToday: true,
    });
    expect(saved.status).toBe(200);
    // What each time a day would ask for comes along, so the page plans anew at the tap.
    const promised = (await plan())?.arrivals.find(({ minutes }) => minutes === 60)?.tasks;
    await call("PUT", "/api/path?tz=Europe/Prague", { lang: "en", minutes: 60 });
    const after = await plan();
    expect(after?.tasks).toEqual(promised);
    expect(after).toMatchObject({
      minutes: 60,
      tasks: [
        { id: "words", target: 7 },
        { id: "learn", target: 7 },
        { id: "practice", done: true },
      ],
    });
    const learnt = async () =>
      (await plan())?.stages.flatMap(({ skills }) => skills.filter(({ done }) => done).map(({ id }) => id));
    expect(await learnt()).toEqual(["A1.2.1"]);

    // Ticked as a step before there were skills, and a skill of another level.
    await learningPathRepository.save(userId, "en", { steps: ["A1-1", "B2.1.1"] });
    const before = await learnt();
    expect(before?.length).toBeGreaterThan(1);
    expect(before?.every((id) => id.startsWith("A1.1."))).toBe(true);
    await call("PUT", "/api/path", { lang: "en", skill: { id: "A1.1.1", done: false } });
    expect(await learnt()).toEqual(before?.filter((id) => id !== "A1.1.1"));
    const kept = (await learningPathRepository.list(userId)).find(({ lang }) => lang === "en");
    expect(kept?.steps).toContain("B2.1.1");

    for (const payload of [
      { lang: "fr", minutes: 30 },
      { lang: "en", minutes: 25 },
      { lang: "en", skill: { id: "Z9.1.1", done: true } },
    ]) {
      expect((await call("PUT", "/api/path", payload)).status).toBe(400);
    }
  });

  it("ends the lost property office when the right thing is handed over", async () => {
    const generateObject: AIPort["generateObject"] = async (_prompt, schema) =>
      schema.parse({
        inOwnWords: null,
        reply: "Thank you!",
        meaning: "Спасибо!",
        aims: [null, null, null],
        better: null,
        hints: [],
        words: [],
      });
    const { call } = await setUp("tester", { ai: { ...deterministicTranslateAi(), generateObject } });
    const play = (payload: object) =>
      call("POST", "/api/path/scene", {
        lang: "en",
        skill: "A1.2.2",
        done: [false, false, false],
        secret: 2,
        ...payload,
      });
    const lines = [{ role: "assistant", content: "I lost my backpack." }];
    expect(await play({ lines, answer: 1 })).toMatchObject({ status: 200, body: { aims: [null, null, null] } });
    expect(await play({ lines, answer: 2 })).toMatchObject({ status: 200, body: { aims: [null, null, "Thank you!"] } });
    for (const payload of [{ lines }, { lines, answer: 8 }, { lines: [], secret: 8 }])
      expect((await play(payload)).status).toBe(400);
  });

  it("plays a skill as a scene, and its words can be kept", async () => {
    const prompts: string[] = [];
    let failing = false;
    const words = deterministicTranslateAi();
    const generateObject: AIPort["generateObject"] = async (prompt, schema, ...rest) => {
      if ((schema as unknown) !== sceneTurnSchema) return words.generateObject!(prompt, schema, ...rest);
      if (failing) throw new Error("model down");
      prompts.push(prompt);
      return schema.parse({
        inOwnWords: null,
        reply: "Hi! I'm Tom.",
        meaning: "Привет! Я Том.",
        aims: ["My name is Ann", "Nobody said this", null],
        better: null,
        hints: [{ text: "Nice to meet you!", meaning: "Приятно познакомиться!" }],
        words: [{ text: "nice to meet you", meaning: "приятно познакомиться" }],
      });
    };
    const { web, call, userId } = await setUp("tester", { ai: { ...words, generateObject } });
    const play = (payload: object) =>
      call("POST", "/api/path/scene", { lang: "en", skill: "A1.1.1", done: [false, false, false], ...payload });

    expect(await play({ lines: [] })).toMatchObject({
      status: 200,
      body: { reply: "Hi! I'm Tom.", aims: [null, null, null] },
    });
    const lines = [
      { role: "assistant", content: "Hi! I'm Tom." },
      { role: "user", content: "Hello! My name is Ann." },
    ];
    expect((await play({ lines })).body).toMatchObject({ aims: ["My name is Ann", null, null] });
    expect(prompts[1]).toContain("Hello! My name is Ann.");
    const used = () =>
      web.bot.services.translationRequestRepository.countRequestsInWindow(
        userId,
        "[mentor]",
        new Date(Date.now() - 60_000),
      );
    expect(await used()).toBe(2);

    failing = true;
    expect(await play({ lines })).toMatchObject({ status: 502, body: { code: "mentor_failed" } });
    expect(await used()).toBe(2);

    for (const payload of [
      { lines: lines.slice(0, 1) },
      { lines, lang: "fr" },
      { lines, skill: "Z9.1.1" },
      { lines, done: [true] },
      { lines: [{ role: "user", content: " " }] },
    ]) {
      expect((await play(payload)).status).toBe(400);
    }

    expect(await call("POST", "/api/path/words", { lang: "en", text: "hello" })).toMatchObject({
      status: 200,
      body: { entryId: expect.any(Number) },
    });
    expect((await call("POST", "/api/path/words", { lang: "fr", text: "bonjour" })).status).toBe(400);
  });

  it("asks to learn what was saved, and counts a word once it is recalled", async () => {
    const { call } = await setUp("tester", { ai: deterministicTranslateAi() });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const tasks = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { plan: { tasks: { id: string; count: number }[] } }[];
      };
      return Object.fromEntries((languages[0]?.plan.tasks ?? []).map(({ id, count }) => [id, count]));
    };
    await call("POST", "/api/path/words", { lang: "en", text: "hello" });
    expect(await tasks()).toMatchObject({ words: 1, learn: 0 });

    // Due only tomorrow, so the plain deck holds it as practice ahead; the deck of unlearnt words has it now.
    const next = async () =>
      (await call("GET", "/api/review/next?unlearnt=1")).body as { card: { entryId: number } | null };
    const entryId = (await next()).card?.entryId;
    expect(entryId).toEqual(expect.any(Number));
    await call("POST", `/api/review/${entryId}`, { rating: "again", seen: [entryId], unlearnt: true });
    expect(await tasks()).toMatchObject({ learn: 0 });
    expect((await next()).card?.entryId).toBe(entryId);
    await call("POST", `/api/review/${entryId}`, { rating: "good", seen: [entryId], unlearnt: true });
    expect(await tasks()).toMatchObject({ learn: 1 });
    expect(await tasks()).not.toHaveProperty("review");
    expect((await next()).card).toBeNull();
  });

  it("repeats only the words the day counts as repeated", async () => {
    const { call, userId } = await setUp("tester", { ai: deterministicTranslateAi() });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const save = async (text: string) =>
      ((await call("POST", "/api/path/words", { lang: "en", text })).body as { entryId: number }).entryId;
    const [fresh, known] = [await save("hello"), await save("house")];
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    // The new word has waited longer, so the plain deck deals it first.
    for (const [entryId, late] of [
      [fresh, 2],
      [known, 1],
    ] as const) {
      for (const { translationId } of await vocabularyRepository.findEntrySrsRows(userId, entryId)) {
        const dueDate = new Date(yesterday.getTime() - late * 60_000);
        await vocabularyRepository.updateSrsState(translationId, {
          easeFactor: 2.5,
          interval: 1,
          reviewCount: 1,
          dueDate,
        });
      }
    }
    await getDb()
      .insert(wordReviewLog)
      .values({ userId, entryId: known, sessionType: "web", rating: "good", reviewedAt: new Date(0) });
    const review = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { plan: { tasks: { id: string }[] } }[];
      };
      return languages[0]?.plan.tasks.find(({ id }) => id === "review");
    };
    const dealt = async (deck: string) =>
      ((await call("GET", `/api/review/next${deck}`)).body as { card: { entryId: number } | null }).card?.entryId;

    expect(await review()).toMatchObject({ count: 0, target: 1, done: false });
    expect(await dealt("")).toBe(fresh);
    expect(await dealt("?learnt=1")).toBe(known);
    const rated = await call("POST", `/api/review/${known}`, { rating: "again", seen: [known], learnt: true });
    expect(rated.body).toMatchObject({ card: null });
    expect(await review()).toMatchObject({ count: 1, target: 1, done: true });
  });

  // @business Whoever skipped the test is not held at A1: they name their level and their goal, and may still take the test.
  it("lets the learner name their level, and plans from it", async () => {
    const { call, userId } = await setUp("tester");
    type Path = {
      languages: { level: { from: string | null }; tested: boolean; plan: { level: string; goal: string } }[];
    };
    const now = async () => ((await call("GET", "/api/path")).body as Path).languages[0];
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    await userRepository.setLanguageLevel(userId, "en", "C1");
    expect(await now()).toMatchObject({ level: { from: null }, tested: false, plan: { level: "A1", goal: "C1" } });

    const named = await call("PUT", "/api/path", { lang: "en", level: "B2" });
    expect((named.body as Path).languages[0]).toMatchObject({
      level: { from: "B2" },
      tested: false,
      plan: { level: "C1", goal: "C1" },
    });
    expect((await call("PUT", "/api/path", { lang: "en", level: "C2" })).status).toBe(400);
    expect((await call("GET", "/api/me")).body).toMatchObject({ offersLevelTest: false });

    await call("POST", "/api/path/level", { lang: "en", answers: "xxxxxxxxxxxx" });
    expect(await now()).toMatchObject({ level: { from: null }, tested: true, plan: { level: "A1", goal: "C1" } });
    await call("PUT", "/api/path", { lang: "en", level: null });
    expect(await placementRepository.all(userId)).toHaveLength(3);
  });

  it("keeps the learner's words to themselves, and to nobody else", async () => {
    const { call, userId } = await setUp("tester");
    for (const lang of ["en", "de"]) await call("POST", "/api/path/level", { lang, answers: "new" });
    const notes = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { lang: string; plan: { note: string | null } }[];
      };
      return Object.fromEntries(languages.map(({ lang, plan }) => [lang, plan.note]));
    };
    expect(await notes()).toEqual({ en: null, de: null });
    await call("PUT", "/api/path", { lang: "en", note: "  Films without subtitles\n" });
    await call("PUT", "/api/path", { lang: "en", minutes: 10 });
    expect(await notes()).toEqual({ en: "Films without subtitles", de: null });
    await call("PUT", "/api/path", { lang: "en", note: "a".repeat(1000) });
    expect((await notes()).en).toHaveLength(300);
    await call("PUT", "/api/path", { lang: "en", note: " " });
    expect(await notes()).toEqual({ en: null, de: null });
    expect((await learningPathRepository.list(userId)).find(({ lang }) => lang === "en")?.minutes).toBe(10);
  });

  // @business A learner may do the day's words in a game: it counts the same as the cards.
  it("moves with the words answered in the games", async () => {
    const { call, userId } = await setUp("tester", { ai: deterministicTranslateAi() });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const tasks = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { plan: { tasks: { id: string; count: number; target: number }[] } }[];
      };
      return Object.fromEntries(
        (languages[0]?.plan.tasks ?? []).map(({ id, count, target }) => [id, `${count}/${target}`]),
      );
    };
    const play = async (game: "snake" | "feed", entryId: number, result: string, practice = false) =>
      (await call("POST", `/api/games/${game}/words/${entryId}`, { result, practice, lang: "en" })).status;

    const byHand = await seedKnownWord(userId, "tree", -1);
    const missed = await seedKnownWord(userId, "table", -1);
    const described = await seedKnownWord(userId, "chair", -1);
    const ahead = await seedKnownWord(userId, "house", 5);
    expect((await tasks()).review).toBe("0/3");

    expect(await play("snake", byHand, "solved")).toBe(204);
    expect((await tasks()).review).toBe("1/3");
    expect(await play("feed", missed, "missed")).toBe(204);
    expect((await tasks()).review).toBe("2/3");
    // As the explain route writes a miss: no grade, and the word stays due.
    await wordReviewRepository.logPractice(userId, { entryId: described }, "explain", { lang: "en" });
    expect((await tasks()).review).toBe("2/3");
    // Not due and only written down: more than the day asked for, never a step back.
    expect(await play("snake", ahead, "skipped", true)).toBe(204);
    expect((await tasks()).review).toBe("3/4");
    expect(await play("snake", described, "helped")).toBe(204);
    expect((await tasks()).review).toBe("4/4");

    const starter = { id: "bottle", language: "en", result: "fed" };
    expect((await call("POST", "/api/games/feed/starters/played", starter)).status).toBe(204);
    const saved = await call("POST", "/api/path/words", { lang: "en", text: "hello" });
    const { entryId: fresh } = saved.body as { entryId: number };
    expect(await tasks()).toMatchObject({ review: "4/4", learn: "0/1" });
    expect(await play("snake", fresh, "skipped", true)).toBe(204);
    expect(await play("feed", fresh, "missed", true)).toBe(204);
    expect(await tasks()).toMatchObject({ review: "4/4", learn: "0/1" });
    expect(await play("feed", fresh, "fed", true)).toBe(204);
    expect(await play("snake", fresh, "solved")).toBe(204);
    expect(await tasks()).toMatchObject({ review: "4/4", learn: "1/1" });
  });

  it("deals and counts only the words of the language the plan is for", async () => {
    const { call, userId } = await setUp("tester", { ai: deterministicTranslateAi() });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    await call("POST", "/api/path/level", { lang: "de", answers: "new" });
    const seed = async (original: string, from: string, to: string, recalled: boolean) => {
      const [source, target, ru] = await Promise.all(
        [from, to, "ru"].map((code) => languageRepository.findByCode(code)),
      );
      if (!source || !target || !ru) throw new Error("Expected the seeded languages");
      const entry = await vocabularyRepository.create(userId, {
        original,
        sourceLangId: source.id,
        inputType: "word",
        translations: [
          { targetLangId: ru.id, text: `слово ${original}`, details: { synonyms: [], examples: [] } },
          { targetLangId: target.id, text: `${original}x`, details: { synonyms: [], examples: [] } },
        ],
      });
      const dueDate = new Date(Date.now() - DAY_MS);
      for (const { id } of entry.translations)
        await vocabularyRepository.updateSrsState(id, { easeFactor: 2.5, interval: 1, dueDate, reviewCount: 1 });
      if (recalled)
        await wordReviewRepository.logReview(userId, entry.id, "web", {
          rating: "good",
          at: new Date(Date.now() - 2 * DAY_MS),
        });
      return entry.id;
    };
    // English first: older, it would lead every deck that forgot the language.
    const [oldEnglish, oldGerman] = [await seed("bridge", "en", "de", true), await seed("Brot", "de", "en", true)];
    const [newGerman, newEnglish] = [await seed("Stuhl", "de", "en", false), await seed("window", "en", "de", false)];

    const deck = async (query: string) => {
      const { body } = await call("GET", `/api/review/next?${query}`);
      return (body as { card: { entryId: number } | null }).card?.entryId ?? null;
    };
    expect(await deck("unlearnt=1&lang=de")).toBe(newGerman);
    expect(await deck(`unlearnt=1&lang=de&seen=${newGerman}`)).toBeNull();
    expect(await deck("unlearnt=1&lang=en")).toBe(newEnglish);
    expect(await deck("learnt=1&lang=de")).toBe(oldGerman);
    expect(await deck(`learnt=1&lang=de&seen=${oldGerman}`)).toBeNull();
    expect(await deck("learnt=1&lang=en")).toBe(oldEnglish);

    const first = async (game: "feed" | "snake", part: object) => {
      const { body } = await call("POST", `/api/games/${game}`, {
        language: "de",
        seen: [],
        seenStarters: [],
        ...part,
      });
      return (body as { game: FeedSession }).game.items[0];
    };
    expect(await first("feed", { unlearnt: true })).toMatchObject({ entryId: newGerman });
    expect(await first("feed", { learnt: true })).toMatchObject({ entryId: oldGerman, due: true });
    expect(await first("snake", { learnt: true })).toMatchObject({ entryId: oldGerman, due: true });

    const tasks = async () => {
      const { languages } = (await call("GET", "/api/path")).body as {
        languages: { lang: string; plan: { tasks: { id: string; count: number; target: number }[] } }[];
      };
      return Object.fromEntries(
        languages.map(({ lang, plan }) => [
          lang,
          Object.fromEntries(plan.tasks.map(({ id, count, target }) => [id, `${count}/${target}`])),
        ]),
      );
    };
    expect(await tasks()).toMatchObject({ en: { review: "0/1", words: "2/5" }, de: { review: "0/1", words: "2/5" } });
    // The next card after an answer is of the same language.
    const rated = await call("POST", `/api/review/${newGerman}`, {
      rating: "good",
      seen: [newGerman],
      unlearnt: true,
      lang: "de",
    });
    expect(rated.body).toMatchObject({ card: null });
    await call("POST", `/api/review/${oldGerman}`, { rating: "good", seen: [], learnt: true, lang: "de" });
    expect(await tasks()).toMatchObject({
      en: { review: "0/1", learn: "0/5" },
      de: { review: "1/1", learn: "1/5" },
    });
  });

  it("deals the unlearnt words first in the game opened to learn them", async () => {
    const { call, userId } = await setUp("tester", { ai: deterministicTranslateAi() });
    for (let i = 0; i < 30; i++) {
      const letters = String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26));
      await seedKnownWord(userId, `word${letters}`, 5, `слово${letters}`);
    }
    const { body } = await call("POST", "/api/path/words", { lang: "en", text: "hello" });
    const { entryId } = body as { entryId: number };
    const first = async (request: object) => {
      const answer = await call("POST", "/api/games/feed", { language: "en", ...request });
      return (answer.body as { game: FeedSession }).game.items[0];
    };
    expect(await first({ unlearnt: true })).toMatchObject({ entryId, due: false });
    await call("POST", `/api/games/feed/words/${entryId}`, { result: "fed", practice: true, lang: "en" });
    expect((await first({ unlearnt: true }))?.entryId).not.toBe(entryId);
  });

  it("keeps the history of what was done", async () => {
    const { call, userId } = await setUp("tester", { ai: deterministicTranslateAi() });
    const history = async (query = "") => (await call("GET", `/api/path/history${query}`)).body as PathHistory;
    expect(await history()).toMatchObject({ earlier: null, days: [] });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    const known = await seedKnownWord(userId, "ridge", -1);
    const fresh = await seedKnownWord(userId, "summit", -1);
    await getDb().$client`delete from word_review_log where entry_id = ${fresh}`;
    for (const id of [known, fresh]) await wordReviewRepository.logReview(userId, id, "web", { rating: "good" });

    const lines = [
      { role: "assistant", content: "Hi! Who are you?", meaning: "Привет! Кто вы?" },
      { role: "user", content: "I are Ann", better: { said: "I are", say: "I am" }, got: [1] },
    ];
    const played = { said: ["Hello!", "I am Ann", "Bye"], better: [{ said: "I are", say: "I am" }], lines };
    const put = (body: object) => call("PUT", "/api/path", { lang: "en", ...body });
    expect((await put({ skill: { id: "A1.1.1", done: true }, practicedToday: true, scene: played })).status).toBe(200);
    await put({ skill: { id: "A1.1.2", done: true } });
    await put({ skill: { id: "A1.1.3", done: true } });
    await put({ skill: { id: "A1.1.3", done: false } });
    expect((await put({ skill: { id: "A1.1.4", done: true }, scene: { said: ["One"], better: [] } })).status).toBe(400);

    const { days, earlier } = await history();
    expect(earlier).toBeNull();
    expect(days).toHaveLength(1);
    expect(days[0]?.items).toEqual([
      expect.objectContaining({ kind: "level", lang: "en" }),
      { kind: "repeated", lang: "en", words: ["ridge"] },
      { kind: "saved", lang: "en", words: ["ridge", "summit"] },
      { kind: "learnt", lang: "en", words: ["summit"] },
      expect.objectContaining({
        kind: "scene",
        skill: "A1.1.1",
        aims: played.said.map((said) => ({ said, aim: expect.any(String) })),
        better: played.better,
        lines,
      }),
      expect.objectContaining({ kind: "step", skill: "A1.1.2" }),
    ]);

    // The day gone through again: its words and no others, each once, then the end.
    const day = `day=${days[0]?.day}&lang=en`;
    type Dealt = { card: { entryId: number } | null };
    const deal = async (seen: number[]) =>
      ((await call("GET", `/api/review/next?${day}&seen=${seen.join(",")}`)).body as Dealt).card?.entryId;
    const first = await deal([]);
    const rated = await call("POST", `/api/review/${first}`, {
      rating: "good",
      seen: [first],
      lang: "en",
      day: days[0]?.day,
    });
    const second = (rated.body as Dealt).card?.entryId;
    expect([first, second].sort()).toEqual([known, fresh].sort());
    expect(await deal([known, fresh])).toBeUndefined();
    expect((await call("GET", "/api/review/next?day=2020-01-01&lang=en")).body).toMatchObject({ card: null });
    expect((await call("GET", `/api/review/next?day=${days[0]?.day}&lang=de`)).body).toMatchObject({ card: null });
    expect((await call("GET", "/api/review/next?day=2020-13-01&lang=en")).status).toBe(400);
    expect(await history("?month=2020-01")).toEqual({ month: "2020-01", earlier: null, days: [] });
    expect((await call("GET", "/api/path/history?month=2026-13")).status).toBe(400);

    const other = await setUp("tester");
    await other.call("POST", "/api/path/level", { lang: "en", answers: "new" });
    expect((await other.call("GET", "/api/path/history")).body).toMatchObject({
      days: [{ items: [{ kind: "level" }] }],
    });
  });

  it("is looked over by the model once a week, and what it puts first comes first", async () => {
    let failing = true;
    const prompts: string[] = [];
    const generateObject: AIPort["generateObject"] = async (prompt, schema) => {
      if ((schema as unknown) === monthSchema) return schema.parse({ text: "За месяц вы повторяли слова." });
      if ((schema as unknown) !== adviceSchema) throw new Error("not asked for here");
      prompts.push(prompt);
      if (failing) throw new Error("model down");
      return schema.parse({ text: "Дальше разговоры о семье.", focus: ["A1.2.1", "Z9"], pace: "shorter" });
    };
    const { call, userId } = await setUp("tester", { ai: { ...deterministicTranslateAi(), generateObject } });
    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    type Advised = { languages: { plan: { summariesDue: string[]; advice: object | null } }[] };
    const plan = async () => ((await call("GET", "/api/path")).body as Advised).languages[0]?.plan;
    const ask = () => call("POST", "/api/path/advice", { lang: "en" });

    expect(await plan()).toMatchObject({ summariesDue: [], advice: null });
    expect((await ask()).status).toBe(200);
    expect(prompts).toHaveLength(0);

    const day = 24 * 60 * 60 * 1000;
    for (const ago of [1, 2, 3, 4, 5, 6, 7]) {
      const occurredAt = new Date(Date.now() - ago * day);
      await momentumRepository.recordEvent({ userId, kind: "review", weight: 1, occurredAt, dedupeKey: `t:${ago}` });
    }
    const early = { text: "Вы уже уверенно говорите.", focus: ["A1.2.1"], minutes: null };
    await learningPathRepository.save(userId, "en", { advice: early, advisedAt: new Date(Date.now() - 8 * day) });
    expect(await plan()).toMatchObject({ summariesDue: [], advice: null });
    await ask();
    expect(prompts).toHaveLength(0);

    const plannedDaysAgo = (days: number) =>
      getDb()
        .$client`update placement_results set created_at = now() - make_interval(days => ${days}) where user_id = ${userId}`;
    await plannedDaysAgo(6);
    expect(await plan()).toMatchObject({ summariesDue: [] });
    await plannedDaysAgo(16);
    await learningPathRepository.save(userId, "en", { advisedAt: new Date(Date.now() - 15 * day) });
    expect(await plan()).toMatchObject({ summariesDue: ["week"], advice: null });
    expect((await ask()).status).toBe(200);
    expect(await plan()).toMatchObject({ summariesDue: [], advice: null });
    await ask();
    expect(prompts).toHaveLength(1);

    failing = false;
    await learningPathRepository.save(userId, "en", { advisedAt: new Date(Date.now() - 8 * day) });
    const answers = await Promise.all([ask(), ask()]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect(prompts).toHaveLength(2);
    expect(await plan()).toMatchObject({
      summariesDue: [],
      advice: { text: "Дальше разговоры о семье.", focus: ["A1.2.1"], minutes: 10 },
    });
    expect((await call("POST", "/api/path/advice", { lang: "fr" })).status).toBe(400);

    for (const ago of [8, 9, 10, 11, 12]) {
      const occurredAt = new Date(Date.now() - ago * day);
      await momentumRepository.recordEvent({ userId, kind: "review", weight: 1, occurredAt, dedupeKey: `t:${ago}` });
    }
    await plannedDaysAgo(31);
    expect(await plan()).toMatchObject({ summariesDue: ["month"], month: null });
    await ask();
    expect(await plan()).toMatchObject({ summariesDue: [], month: "За месяц вы повторяли слова." });
    expect(prompts).toHaveLength(2);
    const { days } = (await call("GET", "/api/path/history")).body as PathHistory;
    expect(days[0]?.items.slice(-2)).toEqual([
      { kind: "week", lang: "en", text: "Дальше разговоры о семье." },
      { kind: "month", lang: "en", text: "За месяц вы повторяли слова." },
    ]);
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

  it("leads a beginner along a short route and on to the Ascent", async () => {
    const { call, userId } = await setUp("tester");
    type Route = { days: number; day: number; over: boolean; practised: { id: string }[] };
    type Routed = {
      languages: {
        plan: { level: string; short: Route | null; stages: { skills: { id: string; done: boolean }[] }[] };
      }[];
    };
    const planOf = ({ body }: { body: unknown }) => (body as Routed).languages[0]!.plan;
    const plan = async () => planOf(await call("GET", "/api/path"));
    const walk = async (short: number | null) => planOf(await call("PUT", "/api/path", { lang: "en", short })).short;
    const dayKey = (ago: number) => new Date(Date.now() - ago * DAY_MS).toISOString().slice(0, 10);

    await call("POST", "/api/path/level", { lang: "en", answers: "new" });
    expect(await plan()).toMatchObject({ level: "A1", short: null });
    expect((await call("PUT", "/api/path", { lang: "en", short: 8 })).status).toBe(400);
    expect(await walk(7)).toEqual({ days: 7, day: 1, over: false, practised: [] });

    // Begun twelve days ago and studied on five of them: four with words, one with a scene alone.
    await learningPathRepository.save(userId, "en", { shortFrom: dayKey(12) });
    const [english, german] = await Promise.all(
      ["en", "de"].map(async (code) => {
        const lang = await languageRepository.findByCode(code);
        if (!lang) throw new Error("Expected the seeded languages");
        return vocabularyRepository.create(userId, {
          original: `route-${code}`,
          sourceLangId: lang.id,
          inputType: "word",
          translations: [],
        });
      }),
    );
    const answered = async (entry: { id: number } | undefined, days: number[]) => {
      for (const ago of days) {
        const at = new Date(Date.now() - ago * DAY_MS);
        await wordReviewRepository.logReview(userId, entry!.id, "web", { rating: "good", at });
      }
    };
    await answered(english, [20, 12, 9, 5, 2]);
    // Days of another language are days of another route.
    await answered(german, [4, 3]);
    await getDb()
      .insert(pathJournal)
      .values({
        userId,
        lang: "en",
        at: new Date(Date.now() - 7 * DAY_MS),
        deed: { kind: "scene", skill: "A1.1.1", said: ["Hi", "Ann", "Bye"], better: [] },
      });
    await learningPathRepository.save(userId, "en", { steps: ["A1.1.1"] });
    expect((await plan()).short).toMatchObject({ days: 7, day: 6, over: false, practised: [{ id: "A1.1.1" }] });
    expect(await walk(14)).toMatchObject({ days: 14, day: 6, over: false });

    await answered(english, [4, 3]);
    expect(await walk(7)).toMatchObject({ days: 7, day: 7, over: true });
    // After the end a new route begins today.
    expect(await walk(7)).toMatchObject({ day: 1, over: false, practised: [] });

    expect(await walk(null)).toBeNull();
    const steps = (await plan()).stages.flatMap(({ skills }) => skills.filter(({ done }) => done).map(({ id }) => id));
    expect(steps).toEqual(["A1.1.1"]);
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

    const stranger = await setUp("product", withoutShortRoutes());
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
