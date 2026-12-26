/**
 * Spec — dates written out:
 * 1. In the page's language, with the month by its name.
 * 2. Where the browser has no names of months for the language, in figures, never "M12".
 */
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./i18n", () => ({ lang: { value: "en" } }));

import { longDate, monthAndYear, weekdayAndDate } from "./long-date";

afterEach(() => vi.restoreAllMocks());

describe("dates written out", () => {
  it("names the month", () => {
    expect(weekdayAndDate("2026-12-26")).toBe("Saturday, December 26");
    expect(monthAndYear("2026-12-15")).toBe("December 2026");
  });

  it("falls back to figures where the browser has no names", () => {
    const real = Date.prototype.toLocaleDateString;
    vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (this: Date, locale, options) {
      return locale === "en" ? "2026 M12 26" : real.call(this, locale, options);
    });
    expect(weekdayAndDate("2026-12-26")).toBe("26.12.2026");
    expect(longDate("2026-12-26T12:00")).toBe("26.12.2026");
    expect(monthAndYear("2026-12-15")).toMatch(/^12[./]2026$/);
  });
});
