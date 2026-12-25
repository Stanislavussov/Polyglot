import type { CefrLevel } from "../../shared/cefr.js";
import type { Exercise } from "../exercises/types.js";

/** The version of the shape below. A migration arrives before the new containers: rows of an unknown one are passed over. */
export const STUDY_FORMAT = 1;

export const GRAMMAR_GROUPS = ["verb", "noun", "sentence", "link"] as const;
export type GrammarGroup = (typeof GRAMMAR_GROUPS)[number];

export interface GrammarSource {
  url: string;
  section: string;
  /** Reasons it confirms. A reason with no source keeps the topic from being published. */
  reasons: string[];
  readOn: string;
}

/** A short text read before the rule, with questions about its sense. The questions are in `GrammarTexts.notice`. */
export interface GrammarNotice {
  text: string;
  questions: { id: string; answer: string; wrong: string[] }[];
}

export interface GrammarLesson {
  /** Its number in the topic, never given anew: progress is kept by it. */
  n: number;
  /** Its place on the Path, `B2.1.1/2`. The track goes in the same order. */
  place: string;
  notice?: GrammarNotice;
  exercises: Exercise[];
  /** Two samples to compare one's own phrase with. */
  samples: [string, string];
}

/** What is the same for every interface language. `mix` trains topics already met and brings no rule of its own. */
export interface GrammarTopic {
  id: string;
  kind: "topic" | "mix";
  lang: string;
  group: GrammarGroup;
  level: CefrLevel;
  /** Name of the form, as grammars call it: "past continuous, past simple". */
  form: string;
  variety: string;
  sources: GrammarSource[];
  prerequisites: string[];
  /** For a topic: what it is mistaken for. For a mix: what it trains. */
  related: string[];
  /** Cells that begin with `@` are keys of `GrammarTexts.labels`. */
  forms: string[][];
  reasons: string[];
  examples: string[];
  lessons: GrammarLesson[];
  /** Questions for coming back to the topic; they also replace one taken down. */
  reserve: Exercise[];
}

/** Everything that depends on the interface language. */
export interface GrammarTexts {
  title: string;
  /** Ends "Now you can ...". */
  can: string;
  /** What the topic is for, one line under its name. */
  about: string;
  rule: string;
  /** What a later lesson adds to the rule, by its number. */
  extra: Record<string, string>;
  /** Which forms to choose from: without it a third one would be right too. */
  choice: string;
  /** A habit of the learner's own language that helps or misleads here. */
  native?: string;
  labels: Record<string, string>;
  reasons: Record<string, string>;
  examples: string[];
  /** Questions to the text, by their id. */
  notice: Record<string, string>;
  /** What to write about, by the number of the lesson. */
  own: Record<string, string>;
}

/** `en.verb.past-background/1`. */
export const lessonId = (topicId: string, n: number): string => `${topicId}/${n}`;
export const topicOf = (lesson: string): string => lesson.slice(0, lesson.lastIndexOf("/"));
