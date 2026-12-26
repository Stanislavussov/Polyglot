import { describe, expect, it, vi } from "vitest";
import type { StudyExercise, StudyLesson, TopicReturn } from "./rules-types";
import { type StudyStep, useStudyRun } from "./use-study-run";

const words = { choice: "", labels: {}, reasons: {} };
const exercise = (id: string): StudyExercise => ({
  kind: "choose",
  id,
  reason: "r1",
  prompt: "I ___",
  answer: "go",
  wrong: ["goes", "gone"],
  hash: "h",
});
const back = (ids = ["reserve/1", "reserve/2", "reserve/3"]): TopicReturn => ({
  ...words,
  topicId: "en.verb.old",
  title: "Old",
  step: 0,
  dueOn: "2026-12-01",
  exercises: ids.map(exercise),
});
const lesson = (over: Partial<StudyLesson> = {}): StudyLesson => ({
  ...words,
  id: "en.verb.new/1",
  topicId: "en.verb.new",
  title: "New",
  form: "",
  about: "",
  rule: "",
  forms: [],
  examples: [],
  inEnglish: false,
  sources: [],
  mix: false,
  can: "",
  exercises: Array.from({ length: 8 }, (_, index) => exercise(`l1/${index + 1}`)),
  own: { task: "", samples: [] },
  warmUp: null,
  part: 0,
  answers: {},
  ...over,
});
const name = (step: StudyStep) => (step.kind === "exercise" ? `${step.from} ${step.exercise.id}` : step.kind);

function play(source: Parameters<typeof useStudyRun>[1], reply: (id: string) => string = () => "go") {
  const save = { lesson: vi.fn(), back: vi.fn() };
  const run = useStudyRun("en", source, save);
  const seen: string[] = [];
  while (run.step.value.kind !== "end") {
    const step = run.step.value;
    seen.push(name(step));
    if (step.kind === "exercise") run.answer(reply(step.exercise.id));
    run.next();
  }
  return { save, seen, run };
}

describe("a grammar lesson on the page", () => {
  it("goes from an old topic through the text and the rule to one's own phrase", () => {
    const notice = { text: "", questions: [{ id: "n1/1", ask: "", answer: "a", wrong: ["b"] }] };
    const { seen, save } = play({ lesson: lesson({ warmUp: back(), notice }) });
    expect(seen.slice(0, 6)).toEqual([
      "return reserve/1",
      "return reserve/2",
      "return reserve/3",
      "notice",
      "rule",
      "lesson l1/1",
    ]);
    expect(seen.at(-1)).toBe("own");
    expect(save.back).toHaveBeenCalledTimes(1);
    expect(save.lesson.mock.calls.map(([part]) => part)).toEqual([1, 2, 3]);
  });

  it("asks a missed question once more, after the others, and keeps the first answer", () => {
    const { seen, save } = play({ lesson: lesson() }, (id) => (id === "l1/2" ? "goes" : "go"));
    expect(seen.slice(-3)).toEqual(["lesson l1/8", "again l1/2", "own"]);
    expect(save.lesson.mock.calls.at(-1)?.[1]["l1/2"]).toBe("goes");
  });

  it("asks once even when it is missed again", () => {
    const { seen } = play({ lesson: lesson() }, () => "gone");
    expect(seen.filter((step) => step.startsWith("again"))).toHaveLength(8);
  });

  it("does not ask again what the learner stands by", () => {
    const run = useStudyRun("en", { lesson: lesson({ part: 2 }) }, { lesson: vi.fn(), back: vi.fn() });
    while (run.step.value.kind === "exercise") {
      run.answer("goes");
      run.claim();
      run.next();
    }
    expect(run.step.value.kind).toBe("own");
  });

  it("goes on after the parts done before, with their misses still to come", () => {
    const { seen } = play({
      lesson: lesson({ part: 1, answers: { "l1/1": "goes", "l1/2": "go", "l1/3": "go" }, warmUp: back() }),
    });
    expect(seen[0]).toBe("lesson l1/4");
    expect(seen.at(-2)).toBe("again l1/1");
  });

  it("saves three questions of a returned topic once, with what the learner claims", () => {
    const save = { lesson: vi.fn(), back: vi.fn() };
    const run = useStudyRun("en", { back: back() }, save);
    run.answer("goes");
    run.claim();
    for (const _ of [1, 2, 3]) run.next();
    expect(run.step.value.kind).toBe("end");
    expect(save.back.mock.calls).toEqual([[{ "reserve/1": "goes" }, ["reserve/1"]]]);
    expect(save.lesson).not.toHaveBeenCalled();
  });

  it("never moves its progress back", () => {
    const run = useStudyRun("en", { lesson: lesson() }, { lesson: vi.fn(), back: vi.fn() });
    let last = 0;
    while (run.step.value.kind !== "end") {
      run.answer("gone");
      run.next();
      expect(run.progress.value).toBeGreaterThanOrEqual(last);
      last = run.progress.value;
    }
    expect(last).toBe(1);
  });
});
