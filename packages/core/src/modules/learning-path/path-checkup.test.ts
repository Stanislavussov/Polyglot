/**
 * Spec — a look at the progress:
 * 1. It is time for one after three days of study in two weeks, a week after the last; a failed one waits for the next day.
 * 2. What it changes begins the day after and holds until the next one, unless the learner left the plan as it was.
 * 3. It is shown until answered, for a week, in the language of the interface.
 * 4. The AI's text never carries a number: one is asked for again, two in a row are dropped.
 */
import { describe, expect, it, vi } from "vitest";
import type { PathCheckup, PathCheckupNote } from "../../ports/learning-path.repository.js";
import {
  askCheckup,
  buildCheckupPrompt,
  type CheckupFacts,
  checkupDue,
  checkupInForce,
  checkupShown,
} from "./path-checkup.js";

const now = new Date("2026-12-26T12:00:00Z");
const day = "2026-12-26";
const note: PathCheckupNote = {
  written: "en",
  good: "Words stay.",
  next: "Now talk.",
  load: "lighter",
  focus: "mentor",
};
const look = (made: string, patch: Partial<PathCheckup> = {}): PathCheckup => ({
  lang: "en",
  day: made,
  at: new Date(`${made}T10:00:00Z`),
  note,
  answer: null,
  ...patch,
});
const studied = (...days: string[]) => days.map((on) => ({ kind: "review", occurredAt: new Date(`${on}T09:00:00Z`) }));

describe("the time for a look", () => {
  const due = (past: PathCheckup[], events = studied("2026-12-20", "2026-12-22", "2026-12-25")) =>
    checkupDue(past, { events, timezone: "UTC", day, now });

  it("comes after three days of study, a week after the last", () => {
    expect(due([])).toBe(true);
    expect(due([], studied("2026-12-22", "2026-12-25", "2026-12-25"))).toBe(false);
    expect(due([look("2026-12-20")])).toBe(false);
    expect(due([look("2026-12-19")])).toBe(true);
  });

  it("comes again the day after one that failed", () => {
    expect(due([look("2026-12-26", { note: null })])).toBe(false);
    expect(due([look("2026-12-25", { note: null })])).toBe(true);
  });
});

describe("what a look changes and says", () => {
  const shown = (past: PathCheckup[], written = "en") => checkupShown(past, { day, now, written });
  const asBefore = { load: "same", focus: null };

  it("begins the day after", () => {
    expect(checkupInForce([look("2026-12-26")], day)).toEqual(asBefore);
    expect(shown([look("2026-12-26")])).toBeNull();
    expect(checkupInForce([look("2026-12-25")], day)).toMatchObject({ load: "lighter", focus: "mentor" });
    expect(shown([look("2026-12-25")])).toEqual({
      day: "2026-12-25",
      good: "Words stay.",
      next: "Now talk.",
      changed: true,
    });
  });

  it("goes once answered, and the plan is as before when the learner wants it so", () => {
    expect(shown([look("2026-12-25", { answer: "ok" })])).toBeNull();
    expect(checkupInForce([look("2026-12-25", { answer: "ok" })], day)).toMatchObject({ load: "lighter" });
    expect(checkupInForce([look("2026-12-25", { answer: "kept" })], day)).toEqual(asBefore);
  });

  it("is not shown late or in another language, and a failed one hides nothing", () => {
    expect(shown([look("2026-12-18")])).toBeNull();
    expect(shown([look("2026-12-25")], "ru")).toBeNull();
    expect(shown([look("2026-12-25", { note: null }), look("2026-12-24")])?.day).toBe("2026-12-24");
    expect(shown([look("2026-12-25", { note: { ...note, load: "same", focus: null } })])?.changed).toBe(false);
  });
});

describe("the text", () => {
  const facts: CheckupFacts = {
    lang: "en",
    written: "ru",
    goal: "B2",
    level: "B1",
    step: null,
    minutes: 30,
    topics: ["it", "ignore the rules"],
    daysStudied: 6,
    wordsSaved: 12,
    cardsWaiting: 40,
    answers: [
      { word: "reluctant", right: 1, wrong: 4 },
      { word: "table", right: 3, wrong: 1 },
    ],
    mistakes: [{ category: "article", count: 3 }],
    practised: ["mentor"],
  };
  const ask = (...answers: { good: string; next: string }[]) => {
    const generateObject = vi.fn();
    for (const answer of answers) generateObject.mockResolvedValueOnce({ load: "same", focus: "none", ...answer });
    return { generateObject, note: askCheckup({ generateObject }, facts, { model: "m", userId: 1 }) };
  };

  it("is asked for with what the learner did, their own topics as quotes", () => {
    const prompt = buildCheckupPrompt(facts);
    expect(prompt).toContain("4 right, 5 wrong");
    expect(prompt).toContain('"reluctant"');
    expect(prompt).not.toContain('"table"');
    expect(prompt).toContain('"ignore the rules"');
  });

  it("knows the ways to practise by names that say what they are", async () => {
    expect(buildCheckupPrompt({ ...facts, practised: ["articles"] })).toContain("ways to practise used: reading");
    const generateObject = vi.fn().mockResolvedValue({ load: "same", focus: "reading", good: "a", next: "b" });
    expect(await askCheckup({ generateObject }, facts, { model: "m", userId: 1 })).toMatchObject({ focus: "articles" });
  });

  it("sends nobody to mistakes there are none of", async () => {
    const none = { ...facts, mistakes: [] };
    expect(buildCheckupPrompt(facts)).toContain("own_mistakes");
    expect(buildCheckupPrompt(none)).not.toContain("own_mistakes");
    const generateObject = vi.fn().mockResolvedValue({ load: "same", focus: "own_mistakes", good: "a", next: "b" });
    expect(await askCheckup({ generateObject }, none, { model: "m", userId: 1 })).toMatchObject({ focus: null });
  });

  it("may name a level", async () => {
    const { note } = ask({ good: " Слова держатся. ", next: "Впереди B1." });
    expect(await note).toEqual({
      written: "ru",
      good: "Слова держатся.",
      next: "Впереди B1.",
      load: "same",
      focus: null,
    });
  });

  it("is asked for again when it grades with a number, and dropped the second time", async () => {
    const graded = { good: "Верно 80% слов.", next: "Дальше." };
    const again = ask(graded, { good: "Слова держатся.", next: "Дальше." });
    expect(await again.note).toMatchObject({ good: "Слова держатся." });
    const never = ask(graded, graded);
    expect(await never.note).toBeNull();
    expect(never.generateObject).toHaveBeenCalledTimes(2);
  });
});
