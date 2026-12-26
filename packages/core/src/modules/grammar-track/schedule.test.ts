/**
 * Spec — one next lesson and topics that come back (05, sections 2 and 6):
 * 1. A lesson begun is next, whatever its place; otherwise the order of the Path.
 * 2. The second lesson of a topic waits for another day while there is anything else to do.
 * 3. A mix waits for two of its topics.
 * 4. A topic returns after 3, 10 and 30 days; a miss keeps the step, two misses mark it; the last clean return holds it.
 * 5. Every return has questions of its own.
 * 6. A question taken down is replaced from the reserve, by its own kind first.
 */
import { describe, expect, it } from "vitest";
import type { Exercise } from "../exercises/types.js";
import {
  afterReturn,
  dueTopics,
  firstReturn,
  lessonsInOrder,
  nextLesson,
  returnQuestions,
  withoutHidden,
} from "./schedule.js";
import type { GrammarTopic } from "./types.js";
import { contentState, exerciseHash, exerciseRef, hiddenExercises, marksInForce } from "./visibility.js";

const DAY = "2027-01-10";
const topic = (id: string, places: string[], more: Partial<GrammarTopic> = {}) =>
  ({
    id,
    kind: "topic",
    level: places[0]?.slice(0, 2),
    related: [],
    lessons: places.map((place, index) => ({ n: index + 1, place, exercises: [] })),
    reserve: [],
    ...more,
  }) as unknown as GrammarTopic;
const past = topic("en.verb.a", ["B2.1.1/2", "B2.1.1/6"]);
const perfect = topic("en.verb.b", ["B2.1.1/4"]);
const mix = topic("en.mix.c", ["B2.1.2/2"], { kind: "mix", related: ["en.verb.a", "en.verb.b"] });
const topics = [mix, perfect, past];
const done = (lessonId: string, finishedDay = "2027-01-09") => ({ lessonId, part: 3, finishedDay });

describe("the next lesson", () => {
  const next = (...progress: Parameters<typeof nextLesson>[1][number][]) =>
    nextLesson(topics, progress, DAY)?.id ?? null;

  it("follows the Path", () => {
    expect(lessonsInOrder(topics).map(({ id }) => id)).toEqual([
      "en.verb.a/1",
      "en.verb.b/1",
      "en.verb.a/2",
      "en.mix.c/1",
    ]);
    expect(next()).toBe("en.verb.a/1");
    expect(next(done("en.verb.a/1"))).toBe("en.verb.b/1");
  });

  it("is the one begun", () => {
    expect(next({ lessonId: "en.verb.a/2", part: 1, finishedDay: null })).toBe("en.verb.a/2");
  });

  it("leaves a day between two lessons of a topic, unless nothing else is left", () => {
    expect(next(done("en.verb.a/1", DAY), done("en.verb.b/1"))).toBe("en.mix.c/1");
    expect(next(done("en.verb.a/1", DAY), done("en.verb.b/1"), done("en.mix.c/1"))).toBe("en.verb.a/2");
  });

  it("keeps a mix until two of its topics are met, and ends when all is done", () => {
    expect(nextLesson([mix, perfect, past], [], DAY)?.topic.kind).toBe("topic");
    expect(next(done("en.verb.a/1"), done("en.verb.b/1"), done("en.verb.a/2"))).toBe("en.mix.c/1");
    expect(next(done("en.verb.a/1"), done("en.verb.b/1"), done("en.verb.a/2"), done("en.mix.c/1"))).toBeNull();
  });
});

describe("the next lesson for a known level", () => {
  const by = (...levels: ("A2" | "B1" | "B2" | "C1")[]) =>
    levels.map((level) => topic(`en.${level}`, [`${level}.1.1/2`]));
  const picked = (
    written: GrammarTopic[],
    level: "A1" | "B1" | "B2" | null,
    ...progress: Parameters<typeof nextLesson>[1][number][]
  ) => nextLesson(written, progress, DAY, level)?.topic.level;

  it("is of that level, then of the nearest one, the easier first", () => {
    const written = by("A2", "B1", "B2", "C1");
    expect(picked(written, "B2")).toBe("B2");
    expect(picked(written, "B2", done("en.B2/1"))).toBe("B1");
    expect(picked(written, "B2", done("en.B2/1"), done("en.B1/1"))).toBe("C1");
    expect(picked(written, null)).toBe("A2");
    expect(picked(by("B2", "C1"), "A1")).toBe("B2");
  });

  it("goes on with what was begun, whatever its level", () => {
    expect(picked(by("A2", "B2"), "B2", { lessonId: "en.A2/1", part: 1, finishedDay: null })).toBe("A2");
  });
});

describe("coming back", () => {
  it("counts days on the calendar", () => {
    expect(firstReturn("2026-12-30")).toEqual({ step: 0, dueOn: "2027-01-02", weak: false });
    expect(afterReturn(0, 0, DAY)).toEqual({ step: 1, dueOn: "2027-01-20", weak: false });
    expect(afterReturn(1, 1, DAY)).toEqual({ step: 1, dueOn: "2027-01-20", weak: false });
    expect(afterReturn(1, 2, DAY)).toEqual({ step: 1, dueOn: "2027-01-20", weak: true });
    expect(afterReturn(2, 0, DAY)).toEqual({ step: 3, dueOn: null, weak: false });
  });

  it("asks for the weak ones first and never for what is not due", () => {
    const state = (topicId: string, dueOn: string | null, weak = false) => ({ topicId, dueOn, weak, step: 0 });
    const due = dueTopics(
      [state("late", "2027-01-01"), state("weak", DAY, true), state("later", "2027-01-11"), state("sure", null)],
      DAY,
    );
    expect(due.map(({ topicId }) => topicId)).toEqual(["weak", "late"]);
  });
});

const ask = (id: string, kind: "form" | "fix" = "form"): Exercise =>
  ({ id, kind, prompt: `___ ${id}`, base: "be", accept: ["was"], reason: "r1" }) as Exercise;

describe("the reserve", () => {
  const reserve = Array.from({ length: 12 }, (_, index) => ask(`reserve/${index + 1}`, index % 2 ? "fix" : "form"));

  it("gives every return its own three", () => {
    const ids = (step: number) => returnQuestions(reserve, step).map(({ id }) => id.slice(8));
    expect([ids(0), ids(1), ids(2)]).toEqual([
      ["1", "2", "3"],
      ["4", "5", "6"],
      ["7", "8", "9"],
    ]);
  });

  it("stands in for a question taken down", () => {
    const lesson = [ask("l1/1"), ask("l1/2", "fix")];
    expect(withoutHidden(lesson, reserve, new Set(["l1/2", "reserve/2"])).map(({ id }) => id)).toEqual([
      "l1/1",
      "reserve/4",
    ]);
  });
});

describe("who sees it", () => {
  const exercise = ask("l1/1");
  const row = { hash: "h2", topic: { ...past, reserve: [exercise] } };
  const mark = (ref: string, hash: string, kind: "read" | "hidden" | "shown") => ({
    ref,
    hash,
    mark: kind,
    createdAt: new Date(),
  });

  it("holds a mark for the version it was made on, and the last one wins", () => {
    const state = (...marks: ReturnType<typeof mark>[]) => contentState(row, marksInForce(marks));
    expect(state()).toBe("checked");
    expect(state(mark(past.id, "h1", "read"))).toBe("checked");
    expect(state(mark(past.id, "h2", "read"))).toBe("native-read");
    expect(state(mark(past.id, "h2", "read"), mark(past.id, "h2", "hidden"))).toBe("hidden");
    expect(state(mark(past.id, "h2", "read"), mark(past.id, "h2", "hidden"), mark(past.id, "h2", "shown"))).toBe(
      "native-read",
    );
  });

  it("takes down one exercise alone", () => {
    const marks = marksInForce([mark(exerciseRef(past.id, "l1/1"), exerciseHash(exercise), "hidden")]);
    expect([...hiddenExercises(row.topic, marks)]).toEqual(["l1/1"]);
  });
});
