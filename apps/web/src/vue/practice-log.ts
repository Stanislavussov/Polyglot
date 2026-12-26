import type { PracticeMode } from "@polyglot/core/practice";
import type { PageName } from "../lib/types";
import { client } from "./client";
import { isLearnPage } from "./learn-modes";
import { post } from "./outbox";

export type { PlayedWord, PracticeAnswer } from "../client/practice";

export const practiceStep = client.practice.step;
export const practiceAnswer = client.practice.answer;

/** Answers a page from before the outbox kept with its own game. */
export function adoptUnsent(game: "snake" | "feed", unsent: readonly { entryId: number; result: string }[] = []): void {
  for (const { entryId, result } of unsent) post(`/games/${game}/words/${entryId}`, { result });
}

export function modeOfPage(page: PageName): PracticeMode | null {
  if (page === "review") return "cards";
  return isLearnPage(page) && page !== "learn" && page !== "games" ? (page as PracticeMode) : null;
}
