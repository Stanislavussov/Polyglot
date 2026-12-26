import type { PracticeMode, PracticeStep } from "@polyglot/core/practice";
import type { FeedResult } from "@polyglot/core/word-feed";
import type { SnakeResult } from "@polyglot/core/word-snake";
import { isLearnPage } from "./learn-modes";
import { post } from "./outbox";
import type { PageName } from "./types";

/**
 * The one way every game and mode reports what the learner did: how far they got (`practiceStep`) and how each word
 * went (`practiceAnswer`). A new mode calls these and is in the analysis; cards are answered through their own route.
 */
export function practiceStep(mode: PracticeMode, step: PracticeStep): void {
  post("/practice/steps", { mode, step, at: new Date().toISOString() });
}

export interface PlayedWord {
  entryId: number | null;
  starterId?: string;
  lang: string;
}

export type PracticeAnswer = ({ game: "snake"; result: SnakeResult } | { game: "feed"; result: FeedResult }) & {
  /** Only a record: the answer is too weak a sign to move the word's schedule. */
  practice?: boolean;
  misses?: number;
  /** What was answered instead. */
  given?: string;
};

export function practiceAnswer(word: PlayedWord, { game, ...answer }: PracticeAnswer): void {
  const body = { ...answer, answerId: crypto.randomUUID(), at: new Date().toISOString() };
  if (word.entryId !== null) post(`/games/${game}/words/${word.entryId}`, { ...body, lang: word.lang });
  else if (word.starterId) post(`/games/${game}/starters/played`, { ...body, id: word.starterId, language: word.lang });
}

/** Answers a page from before the outbox kept with its own game. */
export function adoptUnsent(game: "snake" | "feed", unsent: readonly { entryId: number; result: string }[] = []): void {
  for (const { entryId, result } of unsent) post(`/games/${game}/words/${entryId}`, { result });
}

export function modeOfPage(page: PageName): PracticeMode | null {
  if (page === "review") return "cards";
  return isLearnPage(page) && page !== "learn" && page !== "games" ? (page as PracticeMode) : null;
}
