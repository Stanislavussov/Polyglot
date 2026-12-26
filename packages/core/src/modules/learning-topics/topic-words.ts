import type { WordPickerRunRepository } from "../../ports/word-picker.repository.js";
import { localDayKey } from "../momentum/momentum.math.js";
import { topicOfDay, topicsInUse } from "./learning-topics.js";

export interface TopicWordsDeps {
  wordPickerRunRepository: Pick<WordPickerRunRepository, "findTopicEntries">;
}

/** Puts the words saved on the learner's topics before the others, those of today's topic first; the rest stay as they were. */
export type TopicWordsFirst = <T extends { entryId: number }>(cards: readonly T[]) => T[];

export async function topicWordsFirst(
  deps: TopicWordsDeps,
  userId: number,
  settings: ({ timezone?: string } & NonNullable<Parameters<typeof topicsInUse>[0]>) | null,
  now: Date,
): Promise<TopicWordsFirst> {
  const topics = topicsInUse(settings);
  if (topics.length === 0) return (cards) => [...cards];
  const today = topicOfDay(topics, localDayKey(settings?.timezone ?? "UTC", now));
  const saved = await deps.wordPickerRunRepository.findTopicEntries(userId, topics);
  // Saved on two topics, a word belongs to today's if either is.
  const ofTopics = new Set(saved.map(({ entryId }) => entryId));
  const ofToday = new Set(saved.filter(({ topic }) => topic === today).map(({ entryId }) => entryId));
  const place = (id: number) => (ofToday.has(id) ? 0 : ofTopics.has(id) ? 1 : 2);
  return (cards) => [...cards].sort((a, b) => place(a.entryId) - place(b.entryId));
}
