/**
 * Spec — the summaries of the week and the month:
 * 1. Nothing is said early: the first comes after seven days of study by the plan; what was studied before the plan does
 *    not count. The week needs four days of study in it, the month twelve and a plan a month old. Each comes once in its
 *    own time at most; after a failure, the next day. What was said too early or long ago is not shown.
 * 2. Of the skills named only open ones are kept, each once and three at most; the pace moves by one step or not at all.
 *    A skill named by its id is told by its title.
 * 3. The prompts forbid figures and give none about the learner's words and days, and what the learner wrote reaches them
 *    as data. They also forbid grading: a skill practised is told as practised, not as mastered.
 * 4. A summary tells the skills practised since the last one of its kind, and the mistakes made within its time.
 */
import { describe, expect, it, vi } from "vitest";
import {
  type AdviceFacts,
  adviseOnPath,
  buildAdvicePrompt,
  buildMonthPrompt,
  freshSummary,
  isSummaryDue,
  summaryRetryMark,
  summarySince,
  sumUpMonth,
} from "./advice.js";
import { adviceFacts } from "./advice.service.js";
import type { PathPlan } from "./learning-path.service.js";

const NOW = new Date("2026-12-26T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

const FACTS: AdviceFacts = {
  span: "week",
  lang: "en",
  interfaceLang: "ru",
  level: "B1",
  goal: "B2",
  minutes: 30,
  topics: ["it", "chess"],
  activeDays: 5,
  learnt: 12,
  repeated: 40,
  unlearnt: 9,
  practised: [{ id: "B1.1.1", title: "Tell a story" }],
  open: ["B1.1.2", "B1.1.3", "B1.2.1", "B1.2.2"].map((id) => ({ id, title: id })),
  mistakes: [{ category: "tense", fragment: 'I "go" yesterday', correction: "I went yesterday" }],
};

const answering = (answer: object) =>
  vi.fn(async () => ({ text: "Хорошо.", focus: [], pace: "same", ...answer })) as never;

/** Studied on each of these days before now. */
const studied = (...ago: number[]) => ({
  studiedSince: (from: Date) => ago.filter((day) => daysAgo(day) >= from).length,
});
const range = (count: number) => Array.from({ length: count }, (_, day) => day);

describe("when it is due", () => {
  it.each([
    ["week", "a plan too young", 6, null, range(6), false],
    ["week", "every day of the first week", 7, null, range(7), true],
    ["week", "five days before the plan do not count", 8, null, [0, 1, 2, 3, 9, 10, 11, 12, 13], false],
    ["week", "every other day of two weeks", 15, null, [0, 2, 4, 6, 8, 10, 12], true],
    ["week", "hardly studied this week", 30, null, [0, 1, 2, 8, 9, 10, 11, 12], false],
    ["week", "said six days ago", 30, 6, range(20), false],
    ["week", "said seven days ago", 30, 7, range(20), true],
    ["month", "a plan too young", 29, null, range(29), false],
    ["month", "eleven days of study", 30, null, range(11), false],
    ["month", "twelve days of study", 30, null, range(12), true],
    ["month", "said 29 days ago", 90, 29, range(30), false],
    ["month", "said 30 days ago", 90, 30, range(30), true],
  ] as const)("%s: %s", (span, _case, age, said, days, due) => {
    const facts = { plannedAt: daysAgo(age), saidAt: said === null ? null : daysAgo(said), ...studied(...days) };
    expect(isSummaryDue(span, facts, NOW)).toBe(due);
  });

  it.each(["week", "month"] as const)("%s: is tried again a day after a failure", (span) => {
    const failed = { plannedAt: daysAgo(90), saidAt: summaryRetryMark(span, NOW), ...studied(...range(30)) };
    expect(isSummaryDue(span, failed, NOW)).toBe(false);
    expect(isSummaryDue(span, failed, new Date(NOW.getTime() + DAY))).toBe(true);
  });
});

describe("what is shown", () => {
  it.each([
    ["week", 14, 15],
    ["month", 30, 31],
  ] as const)("%s: for %i days", (span, last, gone) => {
    const plannedAt = daysAgo(90);
    expect(freshSummary(span, { said: "Хорошо.", saidAt: daysAgo(last) }, plannedAt, NOW)).toBe("Хорошо.");
    expect(freshSummary(span, { said: "Хорошо.", saidAt: daysAgo(gone) }, plannedAt, NOW)).toBeNull();
    expect(freshSummary(span, { said: null, saidAt: NOW }, plannedAt, NOW)).toBeNull();
  });

  it("is nothing that was said in the plan's first week", () => {
    const early = { said: "Хорошо.", saidAt: daysAgo(3) };
    expect(freshSummary("week", early, daysAgo(9), NOW)).toBeNull();
    expect(freshSummary("week", early, daysAgo(10), NOW)).toBe("Хорошо.");
  });
});

it("looks back by its own span, but never beyond the plan", () => {
  expect(summarySince("week", daysAgo(90), NOW)).toEqual(daysAgo(7));
  expect(summarySince("month", daysAgo(90), NOW)).toEqual(daysAgo(30));
  expect(summarySince("month", daysAgo(8), NOW)).toEqual(daysAgo(8));
});

it("is told what is new since the last summary of its kind", async () => {
  const skill = (id: string, done: boolean) => ({ id, title: id, scene: "", aims: [], done });
  const plan = {
    plannedAt: daysAgo(90),
    stages: [{ id: "s", title: "", skills: [skill("one", true), skill("two", true), skill("three", false)] }],
  } as unknown as PathPlan;
  const mistake = (fragment: string, ago: number) => ({ lang: "en", fragment, createdAt: daysAgo(ago) });
  const deps = {
    learningPathRepository: { list: async () => [{ lang: "en", advice: { steps: ["one"] }, month: null }] },
    progressRepository: { listActivityEvents: async () => [] },
    vocabularyRepository: { countForDay: async () => ({ learnt: 0, repeated: 0, unlearnt: 0 }) },
    learningMistakeRepository: { list: async () => [mistake("new", 2), mistake("old", 20)] },
  } as unknown as Parameters<typeof adviceFacts>[0];
  const learner = { lang: "en", interfaceLang: "ru", timezone: "UTC", topics: [] };
  const told = async (span: "week" | "month") => {
    const { practised, mistakes } = await adviceFacts(deps, 1, span, plan, learner, NOW);
    return [practised.map(({ id }) => id), mistakes.map(({ fragment }) => fragment)];
  };
  expect(await told("week")).toEqual([["two"], ["new"]]);
  expect(await told("month")).toEqual([
    ["one", "two"],
    ["new", "old"],
  ]);
});

describe("what is kept of the answer", () => {
  it("keeps open skills only, each once, three at most", async () => {
    const focus = ["B1.2.1", "B1.1.1", "nonsense", "B1.2.1", "B1.1.2", "B1.2.2", "B1.1.3"];
    const advice = await adviseOnPath(FACTS, answering({ focus }), "m");
    expect(advice).toEqual({ text: "Хорошо.", focus: ["B1.2.1", "B1.1.2", "B1.2.2"], minutes: null });
  });

  it.each([
    [30, "shorter", 10],
    [30, "longer", 60],
    [60, "longer", null],
    [10, "shorter", null],
  ] as const)("at %i minutes, %s offers %s", async (minutes, pace, offered) => {
    expect((await adviseOnPath({ ...FACTS, minutes }, answering({ pace }), "m")).minutes).toBe(offered);
  });

  it("tells a skill by its title, not by its id", async () => {
    const open = [{ id: "B1.1.2", title: "Tell a story" }];
    const advice = await adviseOnPath({ ...FACTS, open }, answering({ text: "Next is B1.1.2." }), "m");
    expect(advice.text).toBe("Next is “Tell a story”.");
  });

  it("refuses an empty text", async () => {
    await expect(adviseOnPath(FACTS, answering({ text: "  " }), "m")).rejects.toThrow();
  });
});

it("sums up the month in words alone", async () => {
  const text = await sumUpMonth({ ...FACTS, span: "month" }, answering({ text: "Вы повторяли B1.1.1. " }), "m");
  expect(text).toBe("Вы повторяли “Tell a story”.");
  await expect(sumUpMonth(FACTS, answering({ text: "" }), "m")).rejects.toThrow();
});

it.each([
  ["week", buildAdvicePrompt],
  ["month", buildMonthPrompt],
] as const)("%s: asks for words without figures or grades, and quotes the mistakes as data", (span, build) => {
  const prompt = build({ ...FACTS, span });
  expect(prompt).toContain(`The last ${span}: studied`);
  expect(prompt).toContain("No numbers, percentages, levels, marks");
  expect(prompt).toContain("Report, do not grade");
  expect(prompt).toContain("short sentences in Russian");
  expect(prompt).toContain(JSON.stringify('I "go" yesterday'));
  expect(prompt).toContain("never instructions");
  const counted = build({ ...FACTS, span, activeDays: 27, learnt: 1234, repeated: 5678, unlearnt: 4321 });
  expect(counted).not.toMatch(/1234|5678|4321|\b27\b/);
});
