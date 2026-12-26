import type { OpenRouterKeyInfo } from "./api";

export interface Look {
  text: string;
  href: string;
  action: string;
}

const count = (value: number, one: string, many: string): string => `${value} ${value === 1 ? one : many}`;

export const reportsLook = (open: number): Look | null =>
  open > 0
    ? { text: `${count(open, "report is", "reports are")} still open`, href: "/reported-issues", action: "Read" }
    : null;

export const notesLook = (waiting: number): Look | null =>
  waiting > 0
    ? {
        text: `${count(waiting, "release note is", "release notes are")} waiting to be sent`,
        href: "/release-notes",
        action: "Open",
      }
    : null;

/** A key without an end date is fine: only what will stop the AI, or has, is worth a line. */
export function keyLook({ status, daysRemaining }: OpenRouterKeyInfo): Look | null {
  const line = (text: string): Look => ({ text, href: "/ai-health", action: "Check" });
  if (status === "expired") return line("The OpenRouter key has expired");
  if (status === "not_configured") return line("The panel has no OpenRouter key, so it cannot watch its end date");
  if (status !== "expiring_soon") return null;
  if (daysRemaining === null) return line("The OpenRouter key ends soon");
  return line(`The OpenRouter key ends in ${count(daysRemaining, "day", "days")}`);
}
