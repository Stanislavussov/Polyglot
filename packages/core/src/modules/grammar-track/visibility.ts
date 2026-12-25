/** Who sees what of the published material. Nothing is stored about it but the marks: the state is worked out here. */
import type { StudyMark, StudyMarkKind, StudyTopicRow } from "../../ports/study-content.repository.js";
import { contentHash } from "../exercises/order.js";
import type { Exercise } from "../exercises/types.js";
import type { GrammarTopic } from "./types.js";

/** `checked`: solved blind twice, no native reader yet, so for the admin and testers alone. */
export type ContentState = "checked" | "native-read" | "hidden";

export const exerciseRef = (topicId: string, exerciseId: string): string => `${topicId}#${exerciseId}`;
export const exerciseHash = (exercise: Exercise): string => contentHash(exercise);

const markKey = (ref: string, hash: string): string => `${ref}@${hash}`;

/** The marks in force. A changed text has another hash, so nothing said about the old one holds for it. */
export function marksInForce(marks: readonly StudyMark[]) {
  const hidden = new Map<string, StudyMarkKind>();
  const read = new Set<string>();
  for (const { ref, hash, mark } of marks) {
    const key = markKey(ref, hash);
    if (mark === "read") read.add(key);
    else hidden.set(key, mark);
  }
  return {
    isHidden: (ref: string, hash: string) => hidden.get(markKey(ref, hash)) === "hidden",
    isRead: (ref: string, hash: string) => read.has(markKey(ref, hash)),
  };
}
export type MarksInForce = ReturnType<typeof marksInForce>;

export function contentState(
  { topic, hash }: Pick<StudyTopicRow, "topic" | "hash">,
  marks: MarksInForce,
): ContentState {
  if (marks.isHidden(topic.id, hash)) return "hidden";
  return marks.isRead(topic.id, hash) ? "native-read" : "checked";
}

export const canSee = (state: ContentState, seesUnread: boolean): boolean =>
  state === "native-read" || (state === "checked" && seesUnread);

export function hiddenExercises(topic: GrammarTopic, marks: MarksInForce): Set<string> {
  const all = [...topic.lessons.flatMap(({ exercises }) => exercises), ...topic.reserve];
  return new Set(
    all.filter((item) => marks.isHidden(exerciseRef(topic.id, item.id), exerciseHash(item))).map(({ id }) => id),
  );
}
