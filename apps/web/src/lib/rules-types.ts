import type { Exercise } from "@polyglot/core/study";

// The grammar track as the server gives it.

export type TopicProgress = "new" | "begun" | "done" | "sure";
export type TopicGroup = "verb" | "noun" | "sentence" | "link";

export interface RulesHome {
  languages: string[];
  lang: string | null;
  next?: { lessonId: string; title: string; about: string; part: number; mix: boolean } | null;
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
