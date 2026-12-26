import { isPaidFeatureId, type PaidFeatureId } from "@polyglot/core/paid-features";
import { isApiError } from "./api-error";

/** Which feature the server refused, or null when the failure is about something else. */
export function lockedFeature(error: unknown): PaidFeatureId | null {
  if (!isApiError(error) || error.code !== "feature_locked") return null;
  return isPaidFeatureId(error.body.feature) ? error.body.feature : null;
}
