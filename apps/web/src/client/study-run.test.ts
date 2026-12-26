import { describe, expect, it, vi } from "vitest";
import type { StudyExercise, StudyLesson, TopicReturn } from "../lib/rules-types";
import { createStudyRun, type StudySource, type StudyStep, studyStep } from "./study-run";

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

/** `saved`: what went to the server, by its address. */
function open(source: StudySource) {
  const [post, report, step] = [vi.fn(), vi.fn().mockResolvedValue(undefined), vi.fn()];
  const run = createStudyRun({ api: { report }, outbox: { post }, practice: { step } }, "en", source);
  const saved = (address: string) =>
    post.mock.calls.filter(([path]) => path.startsWith(address)).map(([, body]) => body);
  return { run, saved, report, step };
}

function play(source: StudySource, reply: (id: string) => string = () => "go") {
  const { run, saved } = open(source);
  const seen: string[] = [];
  while (studyStep(run.get()).kind !== "end") {
    const step = studyStep(run.get());
    seen.push(name(step));
    if (step.kind === "exercise") run.answer(reply(step.exercise.id));
    run.next();
  }
  return { saved, seen };
}

describe("a grammar lesson on the page", () => {
  it("goes from an old topic through the text and the rule to one's own phrase", () => {
    const notice = { text: "", questions: [{ id: "n1/1", ask: "", answer: "a", wrong: ["b"] }] };
    const { seen, saved } = play({ lesson: lesson({ warmUp: back(), notice }) });
    expect(seen.slice(0, 6)).toEqual([
      "return reserve/1",
      "return reserve/2",
      "return reserve/3",
      "notice",
      "rule",
      "lesson l1/1",
    ]);
    expect(seen.at(-1)).toBe("own");
    expect(saved("/rules/return")).toHaveLength(1);
    expect(saved("/rules/lesson").map(({ part }) => part)).toEqual([1, 2, 3]);
  });

  it("asks a missed question once more, after the others, and keeps the first answer", () => {
    const { seen, saved } = play({ lesson: lesson() }, (id) => (id === "l1/2" ? "goes" : "go"));
    expect(seen.slice(-3)).toEqual(["lesson l1/8", "again l1/2", "own"]);
    expect(saved("/rules/lesson").at(-1)?.answers["l1/2"]).toBe("goes");
  });

  it("asks once even when it is missed again", () => {
    const { seen } = play({ lesson: lesson() }, () => "gone");
    expect(seen.filter((step) => step.startsWith("again"))).toHaveLength(8);
  });

  it("does not ask again what the learner stands by", () => {
    const { run } = open({ lesson: lesson({ part: 2 }) });
    while (studyStep(run.get()).kind === "exercise") {
      run.answer("goes");
      run.claim();
      run.next();
    }
    expect(studyStep(run.get()).kind).toBe("own");
  });

  it("goes on after the parts done before, with their misses still to come", () => {
    const { seen } = play({
      lesson: lesson({ part: 1, answers: { "l1/1": "goes", "l1/2": "go", "l1/3": "go" }, warmUp: back() }),
    });
    expect(seen[0]).toBe("lesson l1/4");
    expect(seen.at(-2)).toBe("again l1/1");
  });

  it("saves three questions of a returned topic once, with what the learner claims", () => {
    const { run, saved, step } = open({ back: back() });
    run.answer("goes");
    run.claim();
    for (const _ of [1, 2, 3]) run.next();
    expect(studyStep(run.get()).kind).toBe("end");
    const answered = { answers: { "reserve/1": "goes" }, claimed: ["reserve/1"] };
    expect(saved("/rules/return")).toEqual([{ topicId: "en.verb.old", step: 0, dueOn: "2026-12-01", ...answered }]);
    expect(saved("/rules/lesson")).toEqual([]);
    expect(step.mock.calls).toEqual([
      ["rules", "started"],
      ["rules", "finished"],
    ]);
  });

  it("never moves its progress back", () => {
    const { run } = open({ lesson: lesson() });
    let last = 0;
    while (studyStep(run.get()).kind !== "end") {
      run.answer("gone");
      run.next();
      expect(run.get().progress).toBeGreaterThanOrEqual(last);
      last = run.get().progress;
    }
    expect(last).toBe(1);
  });

  it("sends a complaint with the exercise and what was answered", async () => {
    const { run, report } = open({ lesson: lesson({ part: 2 }) });
    const now = studyStep(run.get());
    const id = now.kind === "exercise" ? now.exercise.id : "";
    await run.complain("mine", "goes");
    expect(report).toHaveBeenCalledWith({
      type: "bug",
      area: "learning",
      description: `My answer fits too. en.verb.new#${id}. Answer: goes`,
      content: { ref: `en.verb.new#${id}`, hash: "h" },
    });
  });
});
