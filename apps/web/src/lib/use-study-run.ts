import { grade } from "@polyglot/core/study";
import { computed, ref } from "vue";
import type { ExerciseWords, StudyExercise, StudyLesson, TopicReturn } from "./rules-types";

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

export interface StudySaves {
  lesson: (part: number, answers: Record<string, string>) => void;
  back: (answers: Record<string, string>, claimed: string[]) => void;
}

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

/** One lesson, or three questions on a topic that came back, from the first screen to the last. */
export function useStudyRun(lang: string, source: { lesson: StudyLesson } | { back: TopicReturn }, save: StudySaves) {
  const lesson = "lesson" in source ? source.lesson : null;
  const back = "back" in source ? source.back : source.lesson.warmUp;
  const steps = ref<StudyStep[]>(
    lesson ? lessonSteps(lesson) : [...returnSteps((source as { back: TopicReturn }).back), { kind: "end" }],
  );
  const at = ref(0);
  const furthest = ref(0);
  const step = computed(() => steps.value[at.value] as StudyStep);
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

  function answer(given: string): void {
    const now = step.value;
    if (now.kind !== "exercise") return;
    if (now.from === "return") returned[now.exercise.id] = given;
    if (now.from !== "lesson") return;
    answers[now.exercise.id] = given;
    if (isMiss(now.exercise, given)) missed.add(now.exercise.id);
  }

  /** "My answer fits too": taken at the learner's word. */
  function claim(): void {
    const now = step.value;
    if (now.kind !== "exercise") return;
    if (now.from === "return") claimed.push(now.exercise.id);
    else missed.delete(now.exercise.id);
  }

  function next(): void {
    const done = step.value;
    if (done.kind === "end") return;
    const after = steps.value[at.value + 1];
    if (done.kind === "exercise") {
      if (done.endsPart) save.lesson(done.endsPart, { ...answers });
      const wasReturn = done.from === "return";
      if (wasReturn && !(after?.kind === "exercise" && after.from === "return"))
        save.back({ ...returned }, [...claimed]);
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
        steps.value.splice(at.value + 1, 0, ...again);
      }
    }
    if (done.kind === "own") save.lesson(PARTS, { ...answers });
    at.value++;
    // A miss adds a question at the end: the line stands still then, it never runs back.
    furthest.value = Math.max(furthest.value, at.value / (steps.value.length - 1));
  }

  /** The next screen begins another part: here it is safe to leave. */
  const restHere = computed(() => {
    const before = steps.value[at.value - 1];
    return before?.kind === "exercise" && before.endsPart !== undefined;
  });

  return { step, at, back, progress: computed(() => furthest.value), restHere, answer, claim, next };
}
