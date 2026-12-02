import { describe, expect, it } from "vitest";
import { navigationStep } from "./navigation";

describe("tapping a menu button", () => {
  it("scrolls back to the top when the learner is already on that page", () => {
    expect(navigationStep("translate", "translate", "")).toBe("top");
  });

  it("opens another page in place", () => {
    expect(navigationStep("mentor", "translate", "")).toBe("open");
  });

  it("reopens the same page when it was reached with a handed-over phrase, so the phrase is dropped", () => {
    expect(navigationStep("translate", "translate", "?q=hola")).toBe("open");
  });
});
