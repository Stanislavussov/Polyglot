import { describe, expect, it } from "vitest";
import { topStripNews } from "./top-strip";

describe("topStripNews", () => {
  it("stays silent when there is no news", () => {
    expect(
      topStripNews({ page: "translate", gift: null, rewards: false, secondWay: false, installOffer: false }),
    ).toBeNull();
    expect(
      topStripNews({ page: "review", gift: null, rewards: false, secondWay: false, installOffer: false }),
    ).toBeNull();
  });

  it("offers the install guide on the start page only, never over a task", () => {
    expect(topStripNews({ page: "translate", gift: null, rewards: false, secondWay: false, installOffer: true })).toBe(
      "install",
    );
    for (const page of ["review", "dictionary", "learn", "snake", "settings"] as const) {
      expect(topStripNews({ page, gift: null, rewards: false, secondWay: false, installOffer: true })).toBeNull();
    }
  });

  it("announces a gift on any page, ahead of the install offer: the server hands it over only once", () => {
    expect(
      topStripNews({ page: "review", gift: "7 days of Plus", rewards: false, secondWay: false, installOffer: false }),
    ).toBe("gift");
    expect(
      topStripNews({ page: "translate", gift: "7 days of Plus", rewards: false, secondWay: false, installOffer: true }),
    ).toBe("gift");
  });

  it("tells about a new reward everywhere but on the page that shows it", () => {
    expect(topStripNews({ page: "dictionary", gift: null, rewards: true, secondWay: false, installOffer: false })).toBe(
      "reward",
    );
    expect(topStripNews({ page: "translate", gift: null, rewards: true, secondWay: false, installOffer: true })).toBe(
      "reward",
    );
    expect(
      topStripNews({ page: "progress", gift: null, rewards: true, secondWay: false, installOffer: false }),
    ).toBeNull();
    expect(
      topStripNews({ page: "review", gift: "7 days of Plus", rewards: true, secondWay: false, installOffer: false }),
    ).toBe("gift");
  });

  it("tells a passkey-only learner to add a second way, on the start page, after a reward, before the install offer", () => {
    const state = { gift: null, rewards: false, secondWay: true, installOffer: true };
    expect(topStripNews({ ...state, page: "translate" })).toBe("second-way");
    expect(topStripNews({ ...state, page: "welcome" })).toBeNull();
    expect(topStripNews({ ...state, page: "review" })).toBeNull();
    expect(topStripNews({ ...state, page: "translate", rewards: true })).toBe("reward");
  });
});
