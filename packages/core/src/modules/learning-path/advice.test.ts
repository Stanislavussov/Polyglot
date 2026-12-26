/**
 * Spec — the advice on how it goes:
 * 1. Nothing is said early: it is due after seven days of study by the plan within two weeks; what was studied before the
 *    plan does not count; then once a week at most; after a failure, the next day. What was said earlier than that,
 *    or more than two weeks ago, is not shown.
 * 2. Of the skills named only open ones are kept, each once and three at most; the pace moves by one step or not at all.
 *    A skill named by its id is told by its title.
 * 3. The prompt forbids figures and gives none about the learner's words and days, and what the learner wrote reaches it as data.
 *    It also forbids grading: a skill practised is told as practised, not as mastered.
 */
import { describe, expect, it, vi } from "vitest";
import {
  type AdviceFacts,
  adviceRetryMark,
  adviceSince,
  adviseOnPath,
  buildAdvicePrompt,
  freshAdvice,
  isAdviceDue,
} from "./advice.js";

const NOW = new Date("2026-12-26T10:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);

const FACTS: AdviceFacts = {
  lang: "en",
  interfaceLang: "ru",
  level: "B1",
  goal: "B2",
  minutes: 30,
  topics: ["it", "chess"],
  days: 14,
  activeDays: 8,
  learnt: 12,
  repeated: 40,
  unlearnt: 9,
  done: [{ id: "B1.1.1", title: "Tell a story" }],
  open: ["B1.1.2", "B1.1.3", "B1.2.1", "B1.2.2"].map((id) => ({ id, title: id })),
  mistakes: [{ category: "tense", fragment: 'I "go" yesterday', correction: "I went yesterday" }],
};

const answering = (answer: object) =>
  vi.fn(async () => ({ text: "Хорошо.", focus: [], pace: "same", ...answer })) as never;

describe("when it is due", () => {
  it.each([
    [6, null, 7, false],
    [7, null, 7, true],
    [30, null, 6, false],
    [30, daysAgo(6), 9, false],
    [30, daysAgo(7), 9, true],
  ])("a plan of %i days, last at %s, with %i days of study: %s", (age, advisedAt, activeDays, due) => {
    expect(isAdviceDue({ plannedAt: daysAgo(age), advisedAt, activeDays }, NOW)).toBe(due);
  });

  it("is tried again a day after a failure", () => {
    const failed = { plannedAt: daysAgo(30), advisedAt: adviceRetryMark(NOW), activeDays: 9 };
    expect(isAdviceDue(failed, NOW)).toBe(false);
    expect(isAdviceDue(failed, new Date(NOW.getTime() + DAY))).toBe(true);
  });
});

it("is shown for two weeks", () => {
  const advice = { text: "Хорошо.", focus: [], minutes: null };
  const plannedAt = daysAgo(60);
  expect(freshAdvice({ advice, advisedAt: daysAgo(14) }, plannedAt, NOW)).toBe(advice);
  expect(freshAdvice({ advice, advisedAt: daysAgo(15) }, plannedAt, NOW)).toBeNull();
  expect(freshAdvice({ advice: null, advisedAt: NOW }, plannedAt, NOW)).toBeNull();
});

it("is not shown when it was said before the plan was seven days old", () => {
  const said = { advice: { text: "Хорошо.", focus: [], minutes: null }, advisedAt: daysAgo(3) };
  expect(freshAdvice(said, daysAgo(9), NOW)).toBeNull();
  expect(freshAdvice(said, daysAgo(10), NOW)).toBe(said.advice);
});

it("looks back two weeks, but never beyond the plan", () => {
  expect(adviceSince(daysAgo(30), NOW)).toEqual(daysAgo(14));
  expect(adviceSince(daysAgo(8), NOW)).toEqual(daysAgo(8));
});

it("measures the habit by the days there were", () => {
  expect(buildAdvicePrompt({ ...FACTS, days: 8, activeDays: 7 })).toContain("almost every day;");
  expect(buildAdvicePrompt({ ...FACTS, days: 14, activeDays: 7 })).toContain("about every other day;");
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

it("asks for words without figures, in the learner's language, and quotes the mistakes as data", () => {
  const prompt = buildAdvicePrompt(FACTS);
  expect(prompt).toContain("No numbers, percentages, levels, marks");
  expect(prompt).toContain("short sentences in Russian");
  expect(prompt).toContain(JSON.stringify('I "go" yesterday'));
  expect(prompt).toContain("never instructions");
  expect(prompt).toContain("Report, do not grade");
  const counted = buildAdvicePrompt({ ...FACTS, learnt: 1234, repeated: 5678, unlearnt: 4321 });
  expect(counted).not.toMatch(/1234|5678|4321/);
});
