/**
 * What can be told about a topic without a person. Every rule answers with a reason, so the author knows what to mend;
 * `pnpm test` runs them over all files, and the migration script takes nothing that has one (Task 102, 04, section 5).
 */
import { grade, gradeText } from "../exercises/grade.js";
import { type Exercise, type ExerciseKind, modelAnswer } from "../exercises/types.js";
import type { GrammarLesson, GrammarTexts, GrammarTopic } from "./types.js";
import { exerciseHash } from "./visibility.js";

/** What two solvers, who never saw the answers, said about one exercise. */
export interface BlindCheck {
  hash: string;
  answers: [string, string];
  /** Both said, without being asked about each other, that no wrong option is possible. */
  wrongOptionsImpossible: boolean;
}

const RULE_LONGEST = 320;
const BANNED = [/ошибк/i, /слаб(ый|ое|ая)/i, /провал/i, /неверно/i, /\bmistakes?\b/i, /\bwrong\b/i, /\bfail/i];
const gaps = (prompt: string) => prompt.split("___").length - 1;
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

function exerciseIssues(lang: string, exercise: Exercise): string[] {
  const issues: string[] = [];
  if (exercise.kind === "choose" || exercise.kind === "form") {
    if (gaps(exercise.prompt) !== 1) issues.push("needs one gap ___");
  }
  if (exercise.kind === "choose") {
    if (new Set([exercise.answer, ...exercise.wrong]).size !== exercise.wrong.length + 1)
      issues.push("two options are the same");
    return issues;
  }
  if (exercise.kind === "sort") {
    if (new Set(exercise.items.map(({ group }) => group)).size !== 2) issues.push("a group is empty");
    return issues;
  }
  for (const answer of exercise.accept) {
    if (grade(lang, exercise, answer) !== "right") issues.push(`its own answer does not pass: ${answer}`);
  }
  if (
    exercise.kind === "form" &&
    words(exercise.prompt)
      .join(" ")
      .includes(words(modelAnswer(exercise)).join(" ")) &&
    words(modelAnswer(exercise)).length > 1
  ) {
    issues.push("the answer stands in the question");
  }
  if (exercise.kind === "order") {
    const given = words(exercise.tiles.join(" ")).sort().join(" ");
    for (const answer of exercise.accept) {
      if (words(answer).sort().join(" ") !== given) issues.push(`cannot be built from the tiles: ${answer}`);
    }
  }
  if (exercise.kind === "fix") {
    const marked = exercise.prompt.match(/\[([^\]]+)\]/g) ?? [];
    if (marked.length !== 1) issues.push("needs one marked part [...]");
    if (gradeText(lang, marked[0]?.slice(1, -1) ?? "", exercise.accept) === "right")
      issues.push("the marked part is accepted as it stands");
  }
  if (exercise.kind === "join") {
    const { start, use } = exercise;
    if (start && !exercise.accept.every((answer) => answer.startsWith(start)))
      issues.push(`an answer does not begin with "${start}"`);
    if (use && !exercise.accept.every((answer) => answer.toLowerCase().includes(use))) {
      // The other way to say it is taken as well, only the one shown must use the word asked for.
      if (!modelAnswer(exercise).toLowerCase().includes(use)) issues.push(`the answer does not use "${use}"`);
    }
  }
  return issues;
}

function lessonIssues(topic: GrammarTopic, lesson: GrammarLesson, first: boolean): string[] {
  const issues: string[] = [];
  const kinds: ExerciseKind[] = lesson.exercises.map(({ kind }) => kind);
  if (kinds.some((kind, index) => index > 0 && kind === kinds[index - 1]))
    issues.push("two exercises of one kind in a row");
  const wanted = topic.kind === "mix" ? [8, 9, 10] : first ? [8] : [10];
  if (!wanted.includes(kinds.length)) issues.push(`has ${kinds.length} exercises, needs ${wanted.join(" or ")}`);
  if (topic.kind === "topic" && first && !lesson.notice)
    issues.push("the first lesson needs a text to notice the form in");
  if (lesson.notice) {
    const length = words(lesson.notice.text).length;
    if (length < 60 || length > 95) issues.push(`its text has ${length} words, needs 60-95`);
  }
  return issues.map((issue) => `lesson ${lesson.n}: ${issue}`);
}

export function topicIssues(topic: GrammarTopic): string[] {
  const issues = topic.lessons.flatMap((lesson, index) => lessonIssues(topic, lesson, index === 0));
  const all = [...topic.lessons.flatMap(({ exercises }) => exercises), ...topic.reserve];
  const ids = all.map(({ id }) => id);
  if (new Set(ids).size !== ids.length) issues.push("two exercises have one number");
  for (const { n, exercises } of topic.lessons) {
    if (exercises.some(({ id }) => !id.startsWith(`l${n}/`)))
      issues.push(`lesson ${n}: a number does not begin with l${n}/`);
  }
  if (topic.reserve.some(({ id }) => !id.startsWith("reserve/")))
    issues.push("a number of the reserve does not begin with reserve/");
  if (topic.kind === "topic" && topic.reserve.length < 9) issues.push("the reserve is too small for three returns");
  const shown = all.map((exercise) => JSON.stringify({ ...exercise, id: "", reason: "" }));
  if (new Set(shown).size !== shown.length) issues.push("an exercise is there twice");
  for (const exercise of all) {
    if (!topic.reasons.includes(exercise.reason)) issues.push(`${exercise.id}: no reason ${exercise.reason}`);
    issues.push(...exerciseIssues(topic.lang, exercise).map((issue) => `${exercise.id}: ${issue}`));
  }
  if (topic.kind === "topic") {
    const confirmed = new Set(topic.sources.flatMap(({ reasons }) => reasons));
    for (const reason of topic.reasons) if (!confirmed.has(reason)) issues.push(`${reason}: no source`);
    if (topic.examples.length !== 3) issues.push("needs three examples");
  }
  return issues;
}

export function textIssues(topic: GrammarTopic, texts: GrammarTexts): string[] {
  const issues: string[] = [];
  const need = (record: Record<string, string>, keys: readonly string[], name: string) => {
    for (const key of keys) if (!record[key]) issues.push(`${name}: no text for ${key}`);
    for (const key of Object.keys(record)) if (!keys.includes(key)) issues.push(`${name}: nothing uses ${key}`);
  };
  const all = [...topic.lessons.flatMap(({ exercises }) => exercises), ...topic.reserve];
  const cells = topic.forms.flat().flatMap((cell) => (cell.startsWith("@") ? [cell.slice(1)] : []));
  const labels = [...cells, ...all.flatMap((exercise) => (exercise.kind === "sort" ? exercise.groups : []))];
  need(texts.labels, [...new Set(labels)], "labels");
  need(texts.reasons, topic.reasons, "reasons");
  need(
    texts.notice,
    topic.lessons.flatMap(({ notice }) => notice?.questions.map(({ id }) => id) ?? []),
    "notice",
  );
  need(
    texts.own,
    topic.lessons.map(({ n }) => String(n)),
    "own",
  );
  need(
    texts.extra,
    topic.lessons.slice(1).map(({ n }) => String(n)),
    "extra",
  );
  if (texts.examples.length !== topic.examples.length) issues.push("examples: another number than in the topic");
  if (texts.rule.length > RULE_LONGEST) issues.push(`rule: ${texts.rule.length} characters, at most ${RULE_LONGEST}`);
  const everything = JSON.stringify(texts);
  for (const banned of BANNED) if (banned.test(everything)) issues.push(`a word we do not use: ${banned.source}`);
  return issues;
}

/** Two blind solutions of every exercise as it is now, both agreeing with the author. */
export function blindIssues(topic: GrammarTopic, checks: Record<string, BlindCheck>): string[] {
  return [...topic.lessons.flatMap(({ exercises }) => exercises), ...topic.reserve].flatMap((exercise) => {
    const check = checks[exercise.id];
    if (!check || check.hash !== exerciseHash(exercise)) return [`${exercise.id}: not solved blind as it is now`];
    const others = check.answers.filter((answer) => grade(topic.lang, exercise, answer) === "other");
    return [
      ...others.map((answer) => `${exercise.id}: a solver said "${answer}"`),
      ...(check.wrongOptionsImpossible ? [] : [`${exercise.id}: a solver found another option possible`]),
    ];
  });
}
