import type { PaidFeatureId } from "@polyglot/core/paid-features";
import { isApiError } from "../lib/api-error";
import { lockedFeature } from "../lib/locked-feature";
import type { Language } from "./language";

export const MAX_MENTOR_QUESTION = 1000;

export interface MentorLimit {
  reason?: "plan" | "daily_ceiling";
  resetAt?: string;
}

/** Why the mentor did not answer, said in one of three ways. `failed`: what to say when nothing better is known. */
export function mentorRefusal(
  t: Language["t"],
  error: unknown,
  failed: string,
): { locked: PaidFeatureId | null; limit: MentorLimit | null; text: string | null } {
  const locked = lockedFeature(error);
  if (locked) return { locked, limit: null, text: null };
  const { code, body } = isApiError(error) ? error : { code: undefined, body: {} };
  if (code === "limit") {
    return { locked: null, limit: { reason: body.reason as MentorLimit["reason"], resetAt: body.resetAt }, text: null };
  }
  const text =
    code === "mentor_limit"
      ? t("web.learn.mentor.limit", { limit: body.limit ?? "" })
      : code === "too_long"
        ? t("web.learn.mentor.tooLong", { max: MAX_MENTOR_QUESTION })
        : t(failed);
  return { locked: null, limit: null, text };
}
