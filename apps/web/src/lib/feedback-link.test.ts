import { describe, expect, it } from "vitest";
import { asksForFeedback, FEEDBACK_PATH } from "./feedback-link";
import { loginUrl, returnPath, welcomeUrl } from "./return-path";

describe("writing to us from the sign-in page", () => {
  const { search } = new URL(loginUrl("/settings/", "?feedback=1"), "https://site.test");

  it("opens the feedback form after signing in", () => {
    expect(returnPath(search)).toBe(FEEDBACK_PATH);
  });

  it("keeps the form in mind through a new learner's first steps", () => {
    const welcome = new URL(welcomeUrl("/settings/", "?feedback=1"), "https://site.test");
    expect(returnPath(welcome.search)).toBe(FEEDBACK_PATH);
  });

  it("is asked for by that address only", () => {
    expect(asksForFeedback(FEEDBACK_PATH)).toBe(true);
    expect(["/settings/", "/translate/?feedback=1"].some(asksForFeedback)).toBe(false);
  });
});
