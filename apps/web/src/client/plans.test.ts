/**
 * Spec — the plan on the page:
 * 1. A tap shows at once, before the server answers.
 * 2. Of several quick taps the last one stays, whatever order the answers come in.
 * 3. A save that fails is taken back, and the page says so.
 * 4. The page opened next reads the plan only after a save made on the page before it, failed or not.
 * 5. A quiet refresh brings what changed elsewhere; one that fails or meets a newer tap leaves the page as it is.
 *    Another time a day is another day's plan, at once as well: the tasks are those of the new pace, with what is done counted.
 *    A short route begins at its first day at once; another length half-way keeps the days walked.
 * 6. Another level is shown as chosen at once; its steps come with the answer, and a failure brings the old level back.
 * 7. Advice comes into the plan that is on the page; without an answer, or with a newer tap on its way, nothing changes.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { patchedPlan } from "../lib/patched-plan";
import type { PathLanguage } from "../lib/types";
import { createPlans, type Plans } from "./plans";
import { createQueue } from "./queue";

const api = { path: vi.fn(), savePath: vi.fn(), levelStep: vi.fn(), pathAdvice: vi.fn() };
let planQueue = createQueue();
const open = () =>
  createPlans({
    api,
    planQueue,
    firstSteps: { mark: vi.fn() },
    learner: { get: () => ({ me: null }), change: vi.fn() },
  });

const language = (learnt: string[] = []): PathLanguage => ({
  lang: "en",
  level: { title: "Between A2 and B1", text: "…", from: "A2" },
  tested: true,
  opensAt: null,
  plan: {
    goal: "B1",
    minutes: 30,
    arrivals: [
      { minutes: 10, at: "2030-01-01T00:00:00Z", tasks: [{ id: "review", done: true, count: 10, target: 10 }] },
      {
        minutes: 30,
        at: "2028-01-01T00:00:00Z",
        tasks: [
          { id: "review", done: false, count: 12, target: 20 },
          { id: "practice", done: false, count: 0, target: 1 },
        ],
      },
    ],
    tasks: [{ id: "practice", done: false, count: 0, target: 1 }],
    level: "B1",
    started: false,
    advice: null,
    note: null,
    short: null,
    month: null,
    summariesDue: [],
    stages: [
      {
        id: "B1.1",
        title: "People",
        skills: ["B1.1.1", "B1.1.2"].map((id) => ({ id, title: id, scene: "…", aims: [], done: learnt.includes(id) })),
      },
    ],
  },
});

const done = (path: Plans) =>
  path
    .get()
    .languages?.[0]?.plan?.stages[0]?.skills.filter((skill) => skill.done)
    .map(({ id }) => id);

beforeEach(() => {
  vi.resetAllMocks();
  planQueue = createQueue();
});

describe("the plan on the page", () => {
  it("shows a short route at once, and another length keeps the days walked", async () => {
    const plan = language().plan!;
    const walked = { days: 7, day: 5, over: false, practised: [{ id: "B1.1.1", title: "" }] } as const;
    const short = (now: Partial<typeof plan>, days: 7 | 14 | null) =>
      patchedPlan({ ...plan, ...now }, { lang: "en", short: days }).short;
    expect(short({}, 7)).toEqual({ days: 7, day: 1, over: false, practised: [] });
    expect(short({ short: { ...walked, practised: [...walked.practised] } }, 14)).toEqual({ ...walked, days: 14 });
    expect(short({ short: { ...walked, over: true, practised: [] } }, 14)).toMatchObject({ day: 1, practised: [] });
    expect(short({ short: { ...walked, practised: [] } }, null)).toBeNull();
    expect(patchedPlan({ ...plan, short: { ...walked, practised: [] } }, { lang: "en", minutes: 10 }).short?.day).toBe(
      5,
    );
  });

  it("shows quick taps at once and keeps the last", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.savePath.mockImplementation(async ({ skill }) => ({
      languages: [language(skill.id === "B1.1.1" ? ["B1.1.1"] : ["B1.1.1", "B1.1.2"])],
    }));
    const path = open();
    await path.load();
    const first = path.save({ lang: "en", skill: { id: "B1.1.1", done: true } });
    expect(done(path)).toEqual(["B1.1.1"]);
    const last = path.save({ lang: "en", skill: { id: "B1.1.2", done: true } });
    expect(done(path)).toEqual(["B1.1.1", "B1.1.2"]);
    await first;
    expect(done(path)).toEqual(["B1.1.1", "B1.1.2"]);
    await last;
    expect(done(path)).toEqual(["B1.1.1", "B1.1.2"]);
    expect(api.savePath).toHaveBeenCalledTimes(2);
  });

  it("takes a failed save back and says so", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.savePath.mockRejectedValue(new Error("offline"));
    const path = open();
    await path.load();
    const saved = path.save({ lang: "en", practicedToday: true });
    expect(path.get().languages?.[0]?.plan?.tasks[0]?.done).toBe(true);
    await saved;
    expect(path.get().languages?.[0]?.plan?.tasks[0]?.done).toBe(false);
    expect(path.get().failed).toBe(true);
  });

  it("plans the day anew when the time changes, before the server answers", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    let answer = (_: unknown): void => {};
    api.savePath.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    api.savePath.mockResolvedValue({ languages: [language()] });
    const path = open();
    await path.load();
    const day = () => path.get().languages?.[0]?.plan?.tasks.map(({ id, done: over }) => [id, over]);
    void path.save({ lang: "en", practicedToday: true });
    void path.save({ lang: "en", minutes: 10 });
    expect(day()).toEqual([["review", true]]);
    const last = path.save({ lang: "en", minutes: 30 });
    expect(day()).toEqual([
      ["review", false],
      ["practice", true],
    ]);
    answer({ languages: [language()] });
    await last;
  });

  it("keeps the learner's own words at once, and drops them when emptied", async () => {
    const kept = language();
    if (kept.plan) kept.plan.note = "Films";
    api.path.mockResolvedValue({ languages: [kept] });
    api.savePath.mockRejectedValue(new Error("offline"));
    const path = open();
    await path.load();
    const note = () => path.get().languages?.[0]?.plan?.note;
    const saved = path.save({ lang: "en", note: "" });
    expect(note()).toBeNull();
    await saved;
    expect(note()).toBe("Films");
    const other = path.save({ lang: "en", minutes: 10 });
    expect(note()).toBe("Films");
    await other;
  });

  it("shows another level as chosen at once, and the old one again when it was not stored", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.savePath.mockRejectedValue(new Error("offline"));
    const path = open();
    await path.load();
    const from = () => path.get().languages?.[0]?.level?.from;
    const saved = path.save({ lang: "en", level: null });
    expect(from()).toBeNull();
    await saved;
    expect(from()).toBe("A2");
    expect(path.get().failed).toBe(true);
    const other = path.save({ lang: "en", minutes: 10 });
    expect(from()).toBe("A2");
    await other;
  });

  it("refreshes without a word, and never over a newer tap", async () => {
    api.path.mockResolvedValueOnce({ languages: [language()] });
    const path = open();
    await path.load();
    api.path.mockResolvedValueOnce({ languages: [language(["B1.1.1"])] });
    await path.refresh();
    expect(done(path)).toEqual(["B1.1.1"]);

    api.path.mockRejectedValueOnce(new Error("offline"));
    await path.refresh();
    expect(path.get().failed).toBe(false);
    expect(done(path)).toEqual(["B1.1.1"]);

    let answer = (_: unknown): void => {};
    api.path.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    let stored = (_: unknown): void => {};
    api.savePath.mockReturnValue(new Promise((resolve) => (stored = resolve)));
    const late = path.refresh();
    await vi.waitFor(() => expect(api.path).toHaveBeenCalledTimes(4));
    const save = path.save({ lang: "en", skill: { id: "B1.1.2", done: true } });
    answer({ languages: [language()] });
    await late;
    expect(done(path)).toEqual(["B1.1.1", "B1.1.2"]);
    stored({ languages: [language(["B1.1.1", "B1.1.2"])] });
    await save;
  });

  it.each([
    ["lands", async () => ({ languages: [language()] })],
    ["fails", async () => Promise.reject(new Error("offline"))],
  ])("another page waits until the save %s", async (_, answer) => {
    const calls: string[] = [];
    api.path.mockImplementation(async () => {
      calls.push("read");
      return { languages: [language()] };
    });
    api.savePath.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push("saved");
      return answer();
    });
    void open().save({ lang: "en", practicedToday: true });
    await open().load();
    expect(calls[0]).toBe("saved");
    expect(calls.at(-1)).toBe("read");
  });
});

describe("the advice", () => {
  const advised = () => {
    const [first] = [language(["B1.1.1"])];
    return { ...first, plan: first?.plan && { ...first.plan, advice: { text: "…", focus: [], minutes: null } } };
  };

  it("comes into the plan on the page", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.pathAdvice.mockResolvedValue({ languages: [advised()] });
    const path = open();
    await path.load();
    await path.askAdvice("en");
    expect(path.get().languages?.[0]?.plan?.advice?.text).toBe("…");
  });

  it("changes nothing when it does not come", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.pathAdvice.mockRejectedValue(new Error("offline"));
    const path = open();
    await path.load();
    await path.askAdvice("en");
    expect(path.get().failed).toBe(false);
    expect(done(path)).toEqual([]);
  });

  it("does not undo a tap made meanwhile", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    let answer = (_: object) => {};
    api.pathAdvice.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    api.savePath.mockReturnValue(new Promise(() => {}));
    const path = open();
    await path.load();
    const asked = path.askAdvice("en");
    void path.save({ lang: "en", skill: { id: "B1.1.2", done: true } });
    await Promise.resolve();
    answer({ languages: [advised()] });
    await asked;
    expect(done(path)).toEqual(["B1.1.2"]);
  });
});
