import type { Exercise } from "@polyglot/core/study";
import { api, request, zoneQuery } from "./api";
import { post } from "./outbox";

export type TopicProgress = "new" | "begun" | "done" | "sure";
export type TopicGroup = "verb" | "noun" | "sentence" | "link";

export interface RulesHome {
  languages: string[];
  lang: string | null;
  next?: { lessonId: string; title: string; about: string; part: number; mix: boolean; harder: boolean } | null;
  offersLevelTest?: boolean;
  returns?: { topicId: string; title: string }[];
  topics?: {
    id: string;
    title: string;
    form: string;
    about: string;
    group: TopicGroup;
    level: string;
    progress: TopicProgress;
  }[];
}

export type StudyExercise = Exercise & { hash: string };

export interface RuleText {
  topicId: string;
  title: string;
  form: string;
  about: string;
  rule: string;
  forms: string[][];
  examples: { text: string; meaning: string }[];
  native?: string;
  inEnglish: boolean;
  sources: { url: string; section: string }[];
}

export interface RuleTopic extends RuleText {
  extra: string[];
  reasons: string[];
  lessonIds: string[];
}

/** What an exercise needs around it, from its topic. */
export interface ExerciseWords {
  choice: string;
  labels: Record<string, string>;
  reasons: Record<string, string>;
}

export interface TopicReturn extends ExerciseWords {
  topicId: string;
  title: string;
  step: number;
  dueOn: string | null;
  exercises: StudyExercise[];
}

export interface StudyLesson extends RuleText, ExerciseWords {
  id: string;
  mix: boolean;
  can: string;
  notice?: { text: string; questions: { id: string; ask: string; answer: string; wrong: string[] }[] };
  exercises: StudyExercise[];
  own: { task: string; samples: string[] };
  warmUp: TopicReturn | null;
  /** Parts done before; the lesson goes on after them. */
  part: number;
  answers: Record<string, string>;
}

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
