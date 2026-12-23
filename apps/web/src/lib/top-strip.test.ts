import { describe, expect, it } from "vitest";
import { topStripNews } from "./top-strip";

describe("topStripNews", () => {
  it("stays silent when there is no news", () => {
    expect(topStripNews({ page: "translate", gift: null, installOffer: false })).toBeNull();
    expect(topStripNews({ page: "review", gift: null, installOffer: false })).toBeNull();
  });

  it("offers the install guide on the start page only, never over a task", () => {
    expect(topStripNews({ page: "translate", gift: null, installOffer: true })).toBe("install");
    for (const page of ["review", "dictionary", "learn", "snake", "settings"] as const) {
      expect(topStripNews({ page, gift: null, installOffer: true })).toBeNull();
    }
  });

  it("announces a gift on any page, ahead of the install offer: the server hands it over only once", () => {
    expect(topStripNews({ page: "review", gift: "7 days of Plus", installOffer: false })).toBe("gift");
    expect(topStripNews({ page: "translate", gift: "7 days of Plus", installOffer: true })).toBe("gift");
  });
});
