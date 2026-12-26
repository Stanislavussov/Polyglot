import type { PaidFeatureId } from "@polyglot/core/paid-features";
import { ApiError } from "../platform/api";
import { t } from "../vue/i18n";
import { lockedFeature } from "../vue/paid-features";

export const MAX_MENTOR_QUESTION = 1000;

export interface MentorLimit {
  reason?: "plan" | "daily_ceiling";
  resetAt?: string;
}

/** Why the mentor did not answer, said in one of three ways. `failed`: what to say when nothing better is known. */
export function mentorRefusal(
  err: unknown,
  failed: string,
): { locked: PaidFeatureId | null; limit: MentorLimit | null; text: string | null } {
  const locked = lockedFeature(err);
  if (locked) return { locked, limit: null, text: null };
  const { code, body } = err instanceof ApiError ? err : { code: undefined, body: {} as ApiError["body"] };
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
