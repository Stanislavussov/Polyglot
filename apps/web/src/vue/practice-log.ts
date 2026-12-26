import type { PracticeMode } from "@polyglot/core/practice";
import { isLearnPage } from "../lib/learn-modes";
import type { PageName } from "../lib/types";
import { client } from "./client";

export const practiceStep = client.practice.step;

export function modeOfPage(page: PageName): PracticeMode | null {
  if (page === "review") return "cards";
  return isLearnPage(page) && page !== "learn" && page !== "games" ? (page as PracticeMode) : null;
}
