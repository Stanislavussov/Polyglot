import type { Failure } from "./messages.js";

/** The server's answer to a refused request, as something to tell the learner. */
export function failureOf(
  action: "lookup" | "detail" | "save" | "remember" | "forget",
  status: number,
  body: { code?: string; reason?: string },
): Failure {
  if (status === 401) return "disconnected";
  if (body.code === "limit") return action === "save" ? "errSaveLimit" : "errLimit";
  if (body.code === "no_languages") return "errNoLanguages";
  if (body.code === "locked") return "errSectionLocked";
  if (body.code === "unknown_word") return action === "detail" ? "errNoDetail" : "errUnknown";
  if (body.code === "cannot_save") return "errCannotSave";
  if (body.code === "rejected") {
    return body.reason === "sentence" || body.reason === "tooLong" ? "errSentence" : "errEmpty";
  }
  return "errGeneral";
}
