import { isApiError } from "./api-error";

export type InputType = "word" | "phrase" | "sentence";

export interface ExploreNotice {
  limit: { reason?: "plan" | "daily_ceiling"; resetAt?: string } | null;
  errorKey: string | null;
  errorParams: Record<string, string | number>;
}

export const NO_NOTICE: ExploreNotice = { limit: null, errorKey: null, errorParams: {} };

/** How a failed etymology, mentor or clarify request reads to the learner, the same on every card. */
export function exploreNotice(error: unknown): ExploreNotice {
  if (!isApiError(error)) return { ...NO_NOTICE, errorKey: "web.common.error" };
  if (error.code === "limit")
    return {
      ...NO_NOTICE,
      limit: { reason: error.body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: error.body.resetAt },
    };
  if (error.code === "mentor_limit")
    return { ...NO_NOTICE, errorKey: "web.explore.mentorLimit", errorParams: { limit: error.body.limit ?? 0 } };
  if (error.status === 504) return { ...NO_NOTICE, errorKey: "web.translate.timeout" };
  return { ...NO_NOTICE, errorKey: "web.common.error" };
}

/** The client's copy of the server's rule, for cards the server did not judge (an expression, a picked word). */
export function etymologyEligible(inputType: InputType): boolean {
  return inputType !== "sentence";
}
