import { describe, expect, it } from "vitest";
import { firstStepsFor, installOfferDue, SETUP_DONE_STEP, SETUP_LEFT_STEP } from "../first-steps.js";

const now = new Date("2026-12-25T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("firstStepsFor", () => {
  it("shows the list to a newcomer for two weeks", () => {
    const user = { onboarded: true, onboardingStep: SETUP_DONE_STEP };
    expect(firstStepsFor({ ...user, createdAt: daysAgo(1) }, now)).toEqual({ setupDone: true });
    expect(firstStepsFor({ ...user, createdAt: daysAgo(15) }, now)).toBeNull();
  });

  it("keeps it for whoever has not finished the setup, however long ago they came", () => {
    const user = { onboarded: true, onboardingStep: SETUP_LEFT_STEP, createdAt: daysAgo(90) };
    expect(firstStepsFor(user, now)).toEqual({ setupDone: false });
  });

  it("leaves alone an old account onboarded by the three-screen flow, and one still in onboarding", () => {
    expect(firstStepsFor({ onboarded: true, onboardingStep: 3, createdAt: daysAgo(200) }, now)).toBeNull();
    expect(firstStepsFor({ onboarded: false, onboardingStep: 2, createdAt: daysAgo(0) }, now)).toBeNull();
  });
});

describe("installOfferDue", () => {
  it("waits three days from the start, and for the end of onboarding", () => {
    expect(installOfferDue({ onboarded: true, createdAt: daysAgo(0) }, now)).toBe(false);
    expect(installOfferDue({ onboarded: true, createdAt: daysAgo(2) }, now)).toBe(false);
    expect(installOfferDue({ onboarded: true, createdAt: daysAgo(3) }, now)).toBe(true);
    expect(installOfferDue({ onboarded: false, createdAt: daysAgo(30) }, now)).toBe(false);
  });
});
