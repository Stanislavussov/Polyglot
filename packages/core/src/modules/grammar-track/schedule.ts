/** When a finished topic comes back, and which lesson is next. Pure: the site and the bot decide alike. */
import type { GrammarTopicState, StudyProgress } from "../../ports/study-progress.repository.js";
import { CEFR_LEVELS, type CefrLevel } from "../../shared/cefr.js";
import type { Exercise } from "../exercises/types.js";
import { type GrammarTopic, lessonId } from "./types.js";

/** Days until a topic returns. After the last clean return it is held for sure. */
export const RETURN_DAYS = [3, 10, 30] as const;
export const SURE_STEP = RETURN_DAYS.length;
/** Parts of a lesson; a short day does one of them. */
export const LESSON_PARTS = 3;
const QUESTIONS_A_RETURN = 3;
const WEAK_MISSES = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

/** `day` is `YYYY-MM-DD` on the learner's calendar: counted without a time zone, so no hour is lost or won. */
export function addToDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export const firstReturn = (day: string): Pick<GrammarTopicState, "step" | "dueOn" | "weak"> => ({
  step: 0,
  dueOn: addToDay(day, RETURN_DAYS[0]),
  weak: false,
});

export function afterReturn(
  step: number,
  misses: number,
  day: string,
): Pick<GrammarTopicState, "step" | "dueOn" | "weak"> {
  const next = misses === 0 ? Math.min(step + 1, SURE_STEP) : step;
  const days = RETURN_DAYS[next];
  return { step: next, dueOn: days === undefined ? null : addToDay(day, days), weak: misses >= WEAK_MISSES };
}

/** Each return has questions of its own: 1-3, 4-6, 7-9. */
export function returnQuestions(reserve: readonly Exercise[], step: number): Exercise[] {
  const from = Math.min(step, SURE_STEP - 1) * QUESTIONS_A_RETURN;
  const own = reserve.slice(from, from + QUESTIONS_A_RETURN);
  return own.length > 0 ? own : reserve.slice(0, QUESTIONS_A_RETURN);
}

export function dueTopics(states: readonly GrammarTopicState[], day: string): GrammarTopicState[] {
  return states
    .filter(({ dueOn }) => dueOn !== null && dueOn <= day)
    .sort((a, b) => Number(b.weak) - Number(a.weak) || (a.dueOn ?? "").localeCompare(b.dueOn ?? ""));
}

export interface LessonRef {
  id: string;
  topic: GrammarTopic;
  n: number;
  place: string;
}

/** Every lesson in the order of the Path. `B2.1.1/2` sorts as it stands: each part is one digit, and A1 < A2 < B1 < B2 < C1. */
export function lessonsInOrder(topics: readonly GrammarTopic[]): LessonRef[] {
  return topics
    .flatMap((topic) => topic.lessons.map(({ n, place }) => ({ id: lessonId(topic.id, n), topic, n, place })))
    .sort((a, b) => a.place.localeCompare(b.place));
}

/** How many levels a topic stands above the learner's; below zero it is easier. */
export const levelsAbove = (topic: CefrLevel, learner: CefrLevel): number =>
  CEFR_LEVELS.indexOf(topic) - CEFR_LEVELS.indexOf(learner);

/**
 * One lesson, always. First what was begun; then the topics nearest to the learner's level, the easier side first, when it
 * is known; among them the order of the Path. The second lesson of a topic waits for another
 * day while there is anything else to do; a mix waits until its topics are done.
 */
export function nextLesson(
  topics: readonly GrammarTopic[],
  progress: readonly Pick<StudyProgress, "lessonId" | "part" | "finishedDay">[],
  day: string,
  level: CefrLevel | null = null,
): LessonRef | null {
  const state = new Map(progress.map((item) => [item.lessonId, item]));
  const isDone = (id: string) => Boolean(state.get(id)?.finishedDay);
  const away = ({ topic }: LessonRef) => (level ? levelsAbove(topic.level, level) : 0);
  // Sorting is stable: within a level the order of the Path stays.
  const left = lessonsInOrder(topics)
    .filter(({ id }) => !isDone(id))
    .sort((a, b) => Math.abs(away(a)) - Math.abs(away(b)) || away(a) - away(b));
  const begun = left.find(({ id }) => (state.get(id)?.part ?? 0) > 0);
  if (begun) return begun;
  const known = new Map(topics.map((topic) => [topic.id, topic]));
  const ready = left.filter(({ topic }) => {
    if (topic.kind !== "mix") return true;
    // At least two of its topics met: with one there is nothing to mix.
    const met = topic.related.filter((id) => known.get(id)?.lessons.some(({ n }) => isDone(lessonId(id, n))));
    const written = topic.related.filter((id) => known.has(id));
    return met.length >= Math.min(2, written.length);
  });
  const sameDay = ({ topic }: LessonRef) =>
    topic.lessons.some(({ n }) => state.get(lessonId(topic.id, n))?.finishedDay === day);
  return ready.find((lesson) => !sameDay(lesson)) ?? ready[0] ?? null;
}

/** A question taken down gives its place to one from the reserve, of its own kind when there is one. */
export function withoutHidden(
  exercises: readonly Exercise[],
  reserve: readonly Exercise[],
  hidden: ReadonlySet<string>,
): Exercise[] {
  const spare = reserve.filter(({ id }) => !hidden.has(id));
  return exercises.flatMap((exercise) => {
    if (!hidden.has(exercise.id)) return [exercise];
    const same = spare.findIndex(({ kind }) => kind === exercise.kind);
    const [instead] = spare.splice(Math.max(same, 0), 1);
    return instead ? [instead] : [];
  });
}
