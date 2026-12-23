/** The settings page with the feedback form already open. The form needs an account, so a guest signs in on the way. */
export const FEEDBACK_PATH = "/settings/?feedback=1";

export function asksForFeedback(path: string): boolean {
  const url = new URL(path, "https://site.invalid");
  return url.pathname === "/settings/" && url.searchParams.get("feedback") === "1";
}
