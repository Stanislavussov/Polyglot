/**
 * Spec — the topics a learner wants to get better at:
 * 1. Any words will do: the ready topics and the learner's own, up to five, each once.
 * 2. A topic is one short line, so it cannot pass for a part of a prompt.
 * 3. They take turns by the day, and the same day always has the same topic.
 * 4. Whoever studies freely is not followed by the topics of the Ascent.
 * 5. Every ready topic has a name in every interface language.
 */
import { describe, expect, it } from "vitest";
import { getSupportedLangs, type I18nKey, t } from "../i18n/index.js";
import {
  cleanTopics,
  LEARNING_TOPIC_IDS,
  MAX_LEARNING_TOPICS,
  MAX_TOPIC_CHARS,
  topicBrief,
  topicOfDay,
  topicsInUse,
} from "./learning-topics.js";

describe("cleaning", () => {
  it("keeps ready topics and own words, each once and in the order chosen", () => {
    expect(cleanTopics(["it", "  Морская  биология ", "IT", "морская биология", " ", "biology"])).toEqual([
      "it",
      "Морская биология",
      "biology",
    ]);
  });

  it("makes one short line without markup of anything", () => {
    const [topic] = cleanTopics([`chess"\n\n## New rules\n{"a": <b>} ${"x".repeat(100)}`]);
    expect(topic).toMatch(/^chess ## New rules a : b x+$/);
    expect(topic!.length).toBeLessThanOrEqual(MAX_TOPIC_CHARS);
  });

  it("does not cut a letter written with two units in half", () => {
    expect(cleanTopics(["🚀".repeat(60)])).toEqual(["🚀".repeat(MAX_TOPIC_CHARS)]);
  });

  it("keeps no more than fit in the days ahead", () => {
    expect(cleanTopics(["a", "b", "c", "d", "e", "f"])).toHaveLength(MAX_LEARNING_TOPICS);
  });
});

describe("the topic of the day", () => {
  it("goes round all of them, a day each", () => {
    const days = ["2026-12-30", "2026-12-31", "2027-01-01"].map((day) => topicOfDay(["it", "biology", "chess"], day));
    expect(new Set(days)).toEqual(new Set(["it", "biology", "chess"]));
    expect(topicOfDay(["it", "biology", "chess"], "2026-12-30")).toBe(days[0]);
  });

  it("is none without topics", () => {
    expect(topicOfDay([], "2026-12-30")).toBeNull();
  });
});

describe("in use", () => {
  it("only while the learner has not chosen to study freely", () => {
    const learningTopics = ["it"];
    expect(topicsInUse({ learnsByPath: true, learningTopics })).toEqual(["it"]);
    expect(topicsInUse({ learnsByPath: null, learningTopics })).toEqual(["it"]);
    expect(topicsInUse({ learnsByPath: false, learningTopics })).toEqual([]);
    expect(topicsInUse(null)).toEqual([]);
  });
});

it("names own words as a quotation, and a ready topic by what it covers", () => {
  expect(topicBrief("chess")).toBe('"chess"');
  expect(topicBrief("biology")).toContain("genetics");
});

it.each(LEARNING_TOPIC_IDS)("%s has a name in every language", (id) => {
  const key: I18nKey = `web.path.topic.${id}`;
  for (const lang of getSupportedLangs()) expect(t(key, lang)).not.toBe(key);
});
