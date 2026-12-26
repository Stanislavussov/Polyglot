import { describe, expect, it } from "vitest";
import { launchTarget } from "./launch";

describe("launchTarget", () => {
  const start = "https://app.test/translate/";

  it("keeps the learner where they were when they tap the app icon again", () => {
    expect(launchTarget(start, "https://app.test/review/?entry=5", start)).toBeNull();
  });

  it("opens the page of a shortcut chosen on the icon", () => {
    expect(launchTarget("https://app.test/review/", "https://app.test/dictionary/", start)).toBe(
      "https://app.test/review/",
    );
  });

  it("translates a word shared from another app", () => {
    expect(launchTarget("https://app.test/translate/?q=hola", start, start)).toBe("https://app.test/translate/?q=hola");
  });

  it("does nothing when the window already shows that page", () => {
    expect(launchTarget("https://app.test/review", "https://app.test/review/", start)).toBeNull();
  });
});
