import type { PageName } from "./types";

export const TERMS_URL = "https://polyglot.monster/terms/";
export const PRIVACY_URL = "https://polyglot.monster/privacy/";

/**
 * Pages whose answers a model writes while the learner waits. Each says so: the EU AI Act (Article 50) asks that people
 * know they are talking to an AI. Ready-made content (kids mode, the level test, most games) is not on the list.
 */
export const AI_PAGES: ReadonlySet<PageName> = new Set<PageName>([
  "translate",
  "ask",
  "mentor",
  "grammar",
  "talk",
  "lesson",
  "expressions",
  "pick",
  "explain",
  "videos",
  "articles",
]);
