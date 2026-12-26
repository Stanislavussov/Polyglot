import type { ClarificationOption } from "./types";

export interface ErrorBody {
  code?: string;
  message?: string;
  // limit: "plan" | "daily_ceiling"; rejected: why the text cannot be translated
  reason?: string;
  resetAt?: string;
  maxLength?: number;
  // needs_clarification, needs_language
  sourceLang?: string;
  options?: ClarificationOption[];
  languages?: string[];
  kind?: "ambiguous" | "unrecognized";
  text?: string;
  // add_language
  lang?: string;
  supported?: boolean;
  // feature_locked, mentor_limit
  feature?: string;
  limit?: number;
  // voice_too_long
  max?: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ErrorBody,
  ) {
    super(body.message ?? body.code ?? `HTTP ${status}`);
    this.name = "ApiError";
  }

  get code(): string | undefined {
    return this.body.code;
  }
}

/** The day's allowance is used up: the learner's own plan, or what the whole app spends in a day. */
export interface UsedUp {
  reason?: "plan" | "daily_ceiling";
  resetAt?: string;
}

/** By name, not by class: a class loaded twice is two classes, and the answer would quietly become "no". */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof Error && error.name === "ApiError";
}

/** Null: it failed for another reason. */
export function usedUp(error: unknown): UsedUp | null {
  if (!isApiError(error) || error.code !== "limit") return null;
  return { reason: error.body.reason as UsedUp["reason"], resetAt: error.body.resetAt };
}
