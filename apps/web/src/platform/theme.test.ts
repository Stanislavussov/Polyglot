import { describe, expect, it } from "vitest";
import { parseThemeChoice, themeAttribute } from "./theme";

describe("parseThemeChoice", () => {
  it("follows the device when nothing was chosen yet", () => {
    expect(parseThemeChoice(null)).toBe("system");
  });

  it("keeps a saved light or dark choice", () => {
    expect(parseThemeChoice("light")).toBe("light");
    expect(parseThemeChoice("dark")).toBe("dark");
  });

  it("falls back to the device for anything it does not know", () => {
    expect(parseThemeChoice("sepia")).toBe("system");
    expect(parseThemeChoice("")).toBe("system");
  });
});

describe("themeAttribute", () => {
  it("pins the page to the chosen theme", () => {
    expect(themeAttribute("light")).toBe("light");
    expect(themeAttribute("dark")).toBe("dark");
  });

  it("leaves the page to the device's own preference for system", () => {
    expect(themeAttribute("system")).toBeNull();
  });
});
