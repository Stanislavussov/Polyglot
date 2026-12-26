/**
 * Grammar lessons (Task 102, slice 1), through the real routes against the topics the migrations brought:
 * - what is in `content/` is what the database has;
 * - closed to everyone but testers and the admin, by the address too;
 * - a lesson done in parts, sent twice, counts once; its topic comes back in three days;
 * - a topic or a question taken down vanishes at once and is replaced; put back, it returns;
 * - three people who say that something is off take a question down, one person three times does not.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { studyContentRepository, studyProgressRepository, userRepository } from "@polyglot/adapter-db";
import { contentHash } from "@polyglot/core";
import { afterEach, describe, expect, it } from "vitest";
import { arrangeOnboardedTranslator } from "../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../bot/src/test-helpers/integration/id-factory.js";
import { createWebHarness } from "./test-helpers/web-harness.js";

const TOPIC = "en.verb.past-background";
const LESSON = `${TOPIC}/1`;

async function setUp(audience: "admin" | "tester" | "product" = "tester", learningLangs = ["en", "de"]) {
  const web = await createWebHarness();
  const telegramId = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(telegramId, { nativeLang: "ru", learningLangs });
  await userRepository.updateAudienceGroup(userId, audience);
  const { cookie } = await web.login(telegramId);
  const call = (method: "GET" | "POST", url: string, payload?: unknown) => web.call(cookie, method, url, payload);
  return { userId, call };
}
type Call = Awaited<ReturnType<typeof setUp>>["call"];
type Lesson = { exercises: { id: string; hash: string }[]; part: number; answers: Record<string, string> };
const lessonOf = async (call: Call) => (await call("GET", `/api/rules/lesson?id=${LESSON}`)).body as Lesson;

/** Marks outlive the test in a shared database: whatever was hidden is put back. */
const putBack: { ref: string; hash: string }[] = [];
const mark = (ref: string, hash: string, kind: "hidden" | "shown") =>
  studyContentRepository.addMark({ ref, hash, mark: kind, userId: null, note: "test" });
afterEach(async () => {
  for (const { ref, hash } of putBack.splice(0)) await mark(ref, hash, "shown");
});

describe("the level found", () => {
  it("is offered until it is known, then says when a topic is above it", async () => {
    const { call } = await setUp();
    expect((await call("GET", "/api/rules")).body).toMatchObject({ offersLevelTest: true, next: { harder: false } });
    expect(await call("POST", "/api/path/level", { lang: "en", answers: "xxxxxxxxxxxx" })).toMatchObject({
      body: { status: "done" },
    });
    // Every topic written so far is for B2.
    expect((await call("GET", "/api/rules")).body).toMatchObject({ offersLevelTest: false, next: { harder: true } });
  });
});

describe("grammar lessons", () => {
  it("are in the database as they are in the files", async () => {
    const lock = JSON.parse(
      readFileSync(join(import.meta.dirname, "../../../content/published.lock.json"), "utf8"),
    ) as Record<string, string>;
    const rows = await studyContentRepository.topics("en", "ru");
    expect(rows.length).toBeGreaterThan(0);
    for (const { topic, hash, texts } of rows) {
      expect([topic.id, hash, contentHash(topic)]).toEqual([topic.id, lock[topic.id], lock[topic.id]]);
      expect(contentHash(texts.ru)).toBe(lock[`${topic.id}.ru`]);
    }
  });

  it("are closed to a learner", async () => {
    const { call } = await setUp("product");
    for (const url of ["/api/rules", `/api/rules/lesson?id=${LESSON}`, `/api/rules/topic?id=${TOPIC}`]) {
      expect(await call("GET", url)).toMatchObject({ status: 403, body: { code: "feature_locked" } });
    }
    expect((await call("GET", "/api/me")).body).toMatchObject({ access: { rules: "off" } });
  });

  it("show the languages that have topics, and say so when none does", async () => {
    expect((await (await setUp()).call("GET", "/api/rules")).body).toMatchObject({
      languages: ["en"],
      lang: "en",
      next: { lessonId: LESSON, part: 0 },
      returns: [],
    });
    expect((await (await setUp("tester", ["de"])).call("GET", "/api/rules")).body).toEqual({
      languages: [],
      lang: null,
    });
  });

  it("go on from the part done, count once when sent twice, and bring the topic back", async () => {
    const { call, userId } = await setUp();
    const { exercises } = await lessonOf(call);
    const answers = { [exercises[0]?.id ?? ""]: "0101" };
    expect(await call("POST", "/api/rules/lesson", { id: LESSON, part: 1, answers })).toMatchObject({
      status: 200,
      body: { finished: false },
    });
    expect(await lessonOf(call)).toMatchObject({ part: 1, answers });
    expect((await call("GET", "/api/rules")).body).toMatchObject({ next: { lessonId: LESSON, part: 1 } });

    const last = () => call("POST", "/api/rules/lesson", { id: LESSON, part: 3, answers });
    expect((await last()).body).toEqual({ finished: true });
    const [state] = await studyProgressRepository.topicStates(userId, "en");
    expect(state).toMatchObject({ topicId: TOPIC, step: 0 });
    expect((await last()).body).toEqual({ finished: false });
    expect(await studyProgressRepository.topicStates(userId, "en")).toEqual([state]);
    expect((await call("GET", "/api/rules")).body).toMatchObject({
      next: { lessonId: "en.verb.past-perfect/2" },
      returns: [],
    });
  });

  it("ask three questions of a topic whose day has come, and move it on", async () => {
    const { call, userId } = await setUp();
    await studyProgressRepository.saveTopicState(
      userId,
      "en",
      { topicId: TOPIC, step: 0, dueOn: "2026-01-01", weak: false },
      null,
    );
    const back = (await call("GET", `/api/rules/return?id=${TOPIC}`)).body as {
      step: number;
      dueOn: string;
      exercises: { id: string; answer?: string; accept?: string[] }[];
    };
    expect(back.exercises).toHaveLength(3);
    const answers = Object.fromEntries(back.exercises.map((item) => [item.id, item.answer ?? item.accept?.[0] ?? ""]));
    const send = () =>
      call("POST", "/api/rules/return", { topicId: TOPIC, step: back.step, dueOn: back.dueOn, answers });
    expect((await send()).body).toEqual({ sure: false });
    await send();
    expect(await studyProgressRepository.topicStates(userId, "en")).toMatchObject([
      { topicId: TOPIC, step: 1, weak: false },
    ]);
  });

  it("lose a topic that was taken down at once, and get it back", async () => {
    const { call } = await setUp();
    const row = (await studyContentRepository.topics("en", "ru")).find(({ topic }) => topic.id === TOPIC);
    const hash = row?.hash ?? "";
    putBack.push({ ref: TOPIC, hash });
    await mark(TOPIC, hash, "hidden");
    expect((await call("GET", `/api/rules/lesson?id=${LESSON}`)).status).toBe(404);
    await mark(TOPIC, hash, "shown");
    expect((await call("GET", `/api/rules/lesson?id=${LESSON}`)).status).toBe(200);
  });

  it("lose a question after three people complained about it, not after one did three times", async () => {
    const people = await Promise.all([1, 2, 3].map(() => setUp()));
    const [first] = people;
    if (!first) throw new Error("nobody");
    const [, question] = (await lessonOf(first.call)).exercises;
    if (!question) throw new Error("no question");
    const ref = `${TOPIC}#${question.id}`;
    putBack.push({ ref, hash: question.hash });
    const complain = ({ call }: { call: Call }) =>
      call("POST", "/api/report", {
        type: "bug",
        area: "learning",
        description: "off",
        content: { ref, hash: question.hash },
      });
    const ids = async () => (await lessonOf(first.call)).exercises.map(({ id }) => id);
    for (let time = 0; time < 3; time++) expect((await complain(first)).status).toBe(204);
    expect(await ids()).toContain(question.id);
    for (const person of people.slice(1)) await complain(person);
    const left = await ids();
    expect(left).not.toContain(question.id);
    expect(left).toHaveLength(8);
    expect(left[1]).toMatch(/^reserve\//);

    // The author looked and put it back: the old complaints no longer count.
    await mark(ref, question.hash, "shown");
    await complain(first);
    expect(await ids()).toContain(question.id);
  });
});
