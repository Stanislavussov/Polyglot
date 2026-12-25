import type { IssueReport } from "./types";

/** Why a learner turns the renewal off, with the words the team reads: the report stays in English whatever the interface. */
const REASONS = {
  tooExpensive: "too expensive",
  rarelyUse: "rarely uses it",
  missingFeature: "something is missing",
  notHappy: "not happy with the quality",
  otherApp: "found another app",
  other: "something else",
} as const;

export type RenewalOffReason = keyof typeof REASONS;

export const RENEWAL_OFF_REASONS = Object.keys(REASONS) as RenewalOffReason[];

/** The answer as ordinary feedback, so it reaches the admin panel and the support mail; null when nothing was said. */
export function renewalOffReport(plan: string, reason: RenewalOffReason | null, comment: string): IssueReport | null {
  const words = comment.trim();
  if (!reason && !words) return null;
  const summary = `Turned off the renewal of ${plan}. Reason: ${reason ? REASONS[reason] : "not picked"}.`;
  return { type: "other", area: "plan", description: words ? `${summary}\n\n${words}` : summary };
}
