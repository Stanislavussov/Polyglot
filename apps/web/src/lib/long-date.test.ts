import { afterEach, describe, expect, it, vi } from "vitest";
import { longDate, monthAndYear } from "./long-date";

vi.mock("./i18n", () => ({ lang: { value: "kk" } }));

afterEach(() => vi.restoreAllMocks());

/** As Chrome answers for a language it has no month names for. */
function withoutKazakhMonths(): void {
  const original = Date.prototype.toLocaleDateString;
  vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (this: Date, locale, options) {
    if (locale === "kk") return options?.day ? "2027 M02 21" : "2027 M02";
    return original.call(this, locale, options);
  });
}

describe("dates in Kazakh", () => {
  it("are written in digits where the browser knows no month names", () => {
    withoutKazakhMonths();
    expect(longDate("2027-02-21T12:00:00Z")).toBe("21.02.2027");
    expect(monthAndYear("2027-02-21T12:00:00Z")).toBe("02.2027");
  });

  it("keep the month's name where the browser knows it", () => {
    expect(longDate("2027-02-21T12:00:00Z")).toContain("ақпан");
  });
});
