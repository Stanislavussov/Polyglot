import type { RunLevel, RunTopic } from "@polyglot/core/run-phrases";

/** Shown under each topic: a name such as "collocations" says little to many learners. */
const EXAMPLES: Readonly<Record<RunTopic, string>> = {
  sentence: "take an umbrella",
  phrasal: "give up, look after",
  irregular: "go, went, gone",
  collocation: "make a decision",
  preposition: "good at, depend on",
  idiom: "a piece of cake",
  confusing: "lend, borrow",
  grammar: "if I had time",
};
/** Where the usual example is from a later level. */
const FIRST_EXAMPLES: Partial<Record<RunTopic, string>> = {
  sentence: "drink water",
  phrasal: "get up, sit down",
  collocation: "have lunch",
  preposition: "at home, in May",
  idiom: "see you later",
  confusing: "this, these",
  grammar: "she likes",
};

export const topicExample = (topic: RunTopic, level: RunLevel): string =>
  (level === "A1" ? FIRST_EXAMPLES[topic] : undefined) ?? EXAMPLES[topic];
