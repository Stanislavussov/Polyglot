import { zoneQuery } from "../client/api";
import type { RulesHome, RuleTopic, StudyExercise, StudyLesson, TopicReturn } from "../lib/rules-types";
import { post } from "../vue/outbox";
import { api } from "./api";
import { request } from "./server";

const query = (params: Record<string, string>): string => {
  const zone = zoneQuery();
  return `${zone || "?"}${zone && "&"}${new URLSearchParams(params)}`;
};

export const rulesApi = {
  home: (lang?: string) => request<RulesHome>("GET", `/rules${lang ? query({ lang }) : zoneQuery()}`),
  topic: (id: string) => request<RuleTopic>("GET", `/rules/topic${query({ id })}`),
  lesson: (id: string) => request<StudyLesson>("GET", `/rules/lesson${query({ id })}`),
  back: (id: string) => request<TopicReturn>("GET", `/rules/return${query({ id })}`),
  // Through the outbox: a lesson done without the network counts once it is back.
  saveLesson: (id: string, part: number, answers: Record<string, string>) =>
    post(`/rules/lesson${zoneQuery()}`, { id, part, answers }),
  saveBack: ({ topicId, step, dueOn }: TopicReturn, answers: Record<string, string>, claimed: string[]) =>
    post(`/rules/return${zoneQuery()}`, { topicId, step, dueOn, answers, claimed }),
  // Not through the outbox: the route takes ten an hour, and one refused for that would hold up everything behind it.
  complain: (topicId: string, { id, hash }: StudyExercise, description: string) =>
    api.report({ type: "bug", area: "learning", description, content: { ref: `${topicId}#${id}`, hash } }),
};
