import { describe, expect, it } from "vitest";
import { isPlainClick, navigationStep } from "./navigation";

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

describe("clicking a menu link", () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

  it("switches the page in place on a plain click", () => {
    expect(isPlainClick(click)).toBe(true);
  });

  it("leaves a click meant for a new tab or window to the browser", () => {
    expect(isPlainClick({ ...click, metaKey: true })).toBe(false);
    expect(isPlainClick({ ...click, ctrlKey: true })).toBe(false);
    expect(isPlainClick({ ...click, button: 1 })).toBe(false);
  });
});
