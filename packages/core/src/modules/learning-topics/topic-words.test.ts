/**
 * Spec — the topics in the word games:
 * 1. Words saved on today's topic lead, then those of the other topics; the rest keep their order.
 * 2. Without topics, or studying freely, nothing is asked for and nothing moves.
 */
import { expect, it, vi } from "vitest";
import { topicOfDay } from "./learning-topics.js";
import { topicWordsFirst } from "./topic-words.js";

const NOW = new Date("2026-12-26T10:00:00Z");
const cards = [1, 2, 3, 4, 5].map((entryId) => ({ entryId }));
const topics = ["it", "chess"];
const today = topicOfDay(topics, "2026-12-26") as string;
const other = topics.find((topic) => topic !== today) as string;

function deps() {
  const findTopicEntries = vi.fn(async () => [
    { entryId: 2, topic: other },
    { entryId: 4, topic: today },
    { entryId: 5, topic: other },
    { entryId: 5, topic: today },
  ]);
  return { wordPickerRunRepository: { findTopicEntries } };
}

it("leads with the words of the day's topic", async () => {
  const first = await topicWordsFirst(deps(), 7, { learningTopics: topics, timezone: "UTC" }, NOW);
  expect(first(cards).map(({ entryId }) => entryId)).toEqual([4, 5, 2, 1, 3]);
});

it.each([
  null,
  { learningTopics: [] },
  { learningTopics: topics, learnsByPath: false },
])("moves nothing for %j", async (settings) => {
  const source = deps();
  const first = await topicWordsFirst(source, 7, settings, NOW);
  expect(first(cards)).toEqual(cards);
  expect(source.wordPickerRunRepository.findTopicEntries).not.toHaveBeenCalled();
});
