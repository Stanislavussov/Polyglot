/** The part of the product a report is about, chosen by the reporter so it reaches the right person. */
export const ISSUE_AREAS = [
  "translation",
  "dictionary",
  "review",
  "learning",
  "notifications",
  "plan",
  "account",
  "other",
] as const;

export type IssueArea = (typeof ISSUE_AREAS)[number];

/** The web form's limit: room for steps to reproduce. The bot's chat dialog keeps its shorter one. */
export const ISSUE_DESCRIPTION_MAX_LENGTH = 4000;
