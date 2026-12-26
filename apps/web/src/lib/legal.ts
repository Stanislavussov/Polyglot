import type { PageName } from "./types";

const SITE = "https://polyglot.monster/";

/** Czech law asks a Czech seller to give these in Czech too; every other language reads the English page. */
export function termsUrl(lang: string): string {
  return `${SITE}${lang === "cs" ? "cs/" : ""}terms/`;
}

export const PRIVACY_URL = `${SITE}privacy/`;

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
