import { grade } from "@polyglot/core/study";
import type { ExerciseWords, StudyExercise, StudyLesson, TopicReturn } from "../lib/rules-types";
import { type Api, zoneQuery } from "./api";
import type { Outbox } from "./outbox";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

export type StudyStep =
  | {
      kind: "exercise";
      exercise: StudyExercise;
      words: ExerciseWords;
      topicId: string;
      from: "return" | "lesson" | "again";
      endsPart?: number;
    }
  | { kind: "notice"; question: NonNullable<StudyLesson["notice"]>["questions"][number] }
  | { kind: "rule" }
  | { kind: "own" }
  | { kind: "end" };

/** Mirrors core's LESSON_PARTS: the first two end inside the practice, the last one at the end of the lesson. */
const PARTS = 3;

/** Where a part ends: the number of exercises done by then. */
const endOfPart = (part: number, count: number): number => Math.round((count * part) / PARTS);

const returnSteps = (back: TopicReturn): StudyStep[] =>
  back.exercises.map((exercise) => ({
    kind: "exercise",
    exercise,
    words: back,
    topicId: back.topicId,
    from: "return",
  }));

function lessonSteps(lesson: StudyLesson): StudyStep[] {
  const { exercises, part } = lesson;
  const ends = new Map(
    Array.from({ length: PARTS - 1 }, (_, index) => [endOfPart(index + 1, exercises.length), index + 1]),
  );
  const practice = exercises.map(
    (exercise, index): StudyStep => ({
      kind: "exercise",
      exercise,
      words: lesson,
      topicId: lesson.topicId,
      from: "lesson",
      ...(ends.has(index + 1) ? { endsPart: ends.get(index + 1) } : {}),
    }),
  );
  // Gone on with: what was read before is not read again, the rule stays one tap away.
  const opening: StudyStep[] =
    part > 0
      ? []
      : [
          ...(lesson.warmUp ? returnSteps(lesson.warmUp) : []),
          ...(lesson.notice?.questions.map((question): StudyStep => ({ kind: "notice", question })) ?? []),
          { kind: "rule" },
        ];
  return [...opening, ...practice.slice(endOfPart(part, exercises.length)), { kind: "own" }, { kind: "end" }];
}

export type StudySource = { lesson: StudyLesson } | { back: TopicReturn };

export interface StudyRunState {
  steps: readonly StudyStep[];
  at: number;
  /** How far the line has gone, 0 to 1. A miss adds a question at the end: the line stands still then, it never runs back. */
  progress: number;
  /** What the learner wrote themselves. */
  own: string;
  /** The samples are shown beside it. */
  compared: boolean;
}

export const studyStep = ({ steps, at }: StudyRunState) => steps[at] as StudyStep;

/** The next screen begins another part: here it is safe to leave. */
export function canRest({ steps, at }: StudyRunState): boolean {
  const before = steps[at - 1];
  return before?.kind === "exercise" && before.endsPart !== undefined;
}

export interface StudyRun extends Store<StudyRunState> {
  lesson: StudyLesson | null;
  /** The topic whose questions open the lesson, or are all of it. */
  back: TopicReturn | null;
  answer: (given: string) => void;
  /** "My answer fits too": taken at the learner's word. */
  claim: () => void;
  complain: (kind: "mine" | "wrong", answer: string) => Promise<void>;
  write: (own: string) => void;
  compare: () => void;
  next: () => void;
}

/** One lesson, or three questions on a topic that came back, from the first screen to the last. */
export function createStudyRun(
  ports: { api: Pick<Api, "report">; outbox: Pick<Outbox, "post">; practice: Pick<Practice, "step"> },
  lang: string,
  source: StudySource,
): StudyRun {
  const { api, outbox, practice } = ports;
  const lesson = "lesson" in source ? source.lesson : null;
  const back = "back" in source ? source.back : source.lesson.warmUp;
  const { get, set, subscribe } = createStore<StudyRunState>({
    steps: "lesson" in source ? lessonSteps(source.lesson) : [...returnSteps(source.back), { kind: "end" }],
    at: 0,
    progress: 0,
    own: "",
    compared: false,
  });
  const answers: Record<string, string> = { ...lesson?.answers };
  const returned: Record<string, string> = {};
  const claimed: string[] = [];
  const isMiss = (exercise: StudyExercise, answer: string) => grade(lang, exercise, answer) === "other";
  // Missed in a part done on another day: still asked once more at the end.
  const missed = new Set(
    (lesson?.exercises ?? [])
      .filter((item) => answers[item.id] !== undefined && isMiss(item, answers[item.id] ?? ""))
      .map(({ id }) => id),
  );

  // Through the outbox: a lesson done without the network counts once it is back.
  function savePart(part: number): void {
    if (lesson) outbox.post(`/rules/lesson${zoneQuery()}`, { id: lesson.id, part, answers: { ...answers } });
  }
  function saveReturn(): void {
    if (!back) return;
    const { topicId, step, dueOn } = back;
    const body = { topicId, step, dueOn, answers: { ...returned }, claimed: [...claimed] };
    outbox.post(`/rules/return${zoneQuery()}`, body);
  }

  practice.step("rules", "started");

  return {
    get,
    subscribe,
    lesson,
    back,
    answer(given) {
      const now = studyStep(get());
      if (now.kind !== "exercise") return;
      if (now.from === "return") returned[now.exercise.id] = given;
      if (now.from !== "lesson") return;
      answers[now.exercise.id] = given;
      if (isMiss(now.exercise, given)) missed.add(now.exercise.id);
    },
    claim() {
      const now = studyStep(get());
      if (now.kind !== "exercise") return;
      if (now.from === "return") claimed.push(now.exercise.id);
      else missed.delete(now.exercise.id);
    },
    async complain(kind, answer) {
      const now = studyStep(get());
      if (now.kind !== "exercise") return;
      const { id, hash } = now.exercise;
      const ref = `${now.topicId}#${id}`;
      const about = kind === "mine" ? "My answer fits too" : "Something is not right here";
      const description = `${about}. ${ref}. Answer: ${answer}`;
      // Not through the outbox: the route takes ten an hour, and one refused for that would hold up everything behind it.
      await api.report({ type: "bug", area: "learning", description, content: { ref, hash } });
    },
    write: (own) => set({ own }),
    compare: () => set({ compared: true }),
    next() {
      const { at, progress, steps } = get();
      const done = studyStep(get());
      if (done.kind === "end") return;
      const after = steps[at + 1];
      let then = steps;
      if (done.kind === "exercise") {
        if (done.endsPart) savePart(done.endsPart);
        if (done.from === "return" && !(after?.kind === "exercise" && after.from === "return")) saveReturn();
        if (done.from === "lesson" && after?.kind === "own" && lesson) {
          const again = lesson.exercises
            .filter(({ id }) => missed.has(id))
            .map(
              (exercise): StudyStep => ({
                kind: "exercise",
                exercise,
                words: lesson,
                topicId: lesson.topicId,
                from: "again",
              }),
            );
          then = [...steps.slice(0, at + 1), ...again, ...steps.slice(at + 1)];
        }
      }
      if (done.kind === "own") savePart(PARTS);
      set({ steps: then, at: at + 1, progress: Math.max(progress, (at + 1) / (then.length - 1)) });
      if (studyStep(get()).kind === "end") practice.step("rules", "finished");
    },
  };
}
