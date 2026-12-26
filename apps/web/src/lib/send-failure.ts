import { ApiError } from "./api-error";

/** The message for a word that did not go out. */
export function sendFailure(error: unknown): string {
  return error instanceof ApiError && error.code === "too_many_words" ? "web.friends.dayLimit" : "web.common.error";
}
