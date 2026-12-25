import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ languages: vi.fn(), topics: vi.fn(), marks: vi.fn(), addMark: vi.fn() }));
vi.mock("@polyglot/adapter-db", () => ({ studyContentRepository: mocks }));

const { studyContentRoutes } = await import("./study-content.js");
const { exerciseHash } = await import("@polyglot/core");

const exercise = {
  kind: "choose",
  id: "l1/1",
  reason: "r1",
  prompt: "I ___",
  answer: "go",
  wrong: ["goes", "gone"],
} as const;
const row = {
  hash: "topichash",
  topic: { id: "en.verb.test", lessons: [{ n: 1, exercises: [exercise] }], reserve: [] },
  texts: { en: { title: "Test" } },
};

async function buildApp() {
  const app = Fastify();
  await app.register(studyContentRoutes);
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.languages.mockResolvedValue(["en"]);
  mocks.topics.mockResolvedValue([row]);
  mocks.marks.mockResolvedValue([]);
});

describe("grammar lessons in the panel", () => {
  it("shows a question taken down, and the topic it is in as still there", async () => {
    mocks.marks.mockResolvedValue([
      {
        ref: "en.verb.test#l1/1",
        hash: exerciseHash({ ...exercise, wrong: [...exercise.wrong] }),
        mark: "hidden",
        createdAt: new Date(),
      },
    ]);
    const res = await (await buildApp()).inject({ method: "GET", url: "/study-content" });
    expect(res.json()).toMatchObject([
      {
        id: "en.verb.test",
        title: "Test",
        state: "checked",
        exercises: [{ text: "I ___", answer: "go", hidden: true }],
      },
    ]);
  });

  it.each([
    [true, "hidden"],
    [false, "shown"],
  ])("hidden: %s is kept as a mark %s of that version", async (hidden, mark) => {
    const payload = { ref: "en.verb.test#l1/1", hash: "abc", hidden };
    const res = await (await buildApp()).inject({ method: "PUT", url: "/study-content/hidden", payload });
    expect(res.statusCode).toBe(204);
    expect(mocks.addMark).toHaveBeenCalledWith(expect.objectContaining({ ref: payload.ref, hash: "abc", mark }));
  });

  it("refuses a name that is no lesson", async () => {
    const payload = { ref: "nonsense", hash: "abc", hidden: true };
    const res = await (await buildApp()).inject({ method: "PUT", url: "/study-content/hidden", payload });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(mocks.addMark).not.toHaveBeenCalled();
  });
});
