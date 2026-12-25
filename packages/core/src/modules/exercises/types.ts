/**
 * Exercises written beforehand and checked by code (Task 102). The answers travel with the exercise: this is practice, not
 * a test, so a lesson goes on without the network. Ships to the browser through `@polyglot/core/study`: imports nothing.
 */
interface Base {
  /** `l1/3`, `reserve/2`: stored with what a learner answered, so a number is never given to another exercise. */
  id: string;
  /** Why this is the answer: a key of the topic's `reasons`. */
  reason: string;
}

/** One of three. The page mixes the options, so a correct one has no place of its own. */
export type ChooseExercise = Base & { kind: "choose"; prompt: string; answer: string; wrong: string[] };
/** Put into the right form; `base` is what stands in brackets. The first of `accept` is the one shown. */
export type FormExercise = Base & { kind: "form"; prompt: string; base: string; accept: string[] };
export type OrderExercise = Base & { kind: "order"; tiles: string[]; accept: string[] };
/** Two piles, named by two of the topic's `labels`. */
export type SortExercise = Base & {
  kind: "sort";
  groups: [string, string];
  items: { text: string; group: 0 | 1 }[];
};
/** Rewrite the marked part: `[...]` in the prompt. */
export type FixExercise = Base & { kind: "fix"; prompt: string; accept: string[] };
/** Say it as one sentence: with the word `use`, or going on from `start`. */
export type JoinExercise = Base & { kind: "join"; from: string[]; use?: string; start?: string; accept: string[] };

export type Exercise = ChooseExercise | FormExercise | OrderExercise | SortExercise | FixExercise | JoinExercise;
export type ExerciseKind = Exercise["kind"];

/** `right`; `close`: taken, and the exact spelling is shown; `other`: the page shows the answer and its reason. */
export type Verdict = "right" | "close" | "other";

/** What the learner is shown as the answer. */
export function modelAnswer(exercise: Exercise): string {
  if (exercise.kind === "choose") return exercise.answer;
  if (exercise.kind === "sort") return exercise.items.map(({ group }) => group).join("");
  return exercise.accept[0] ?? "";
}
