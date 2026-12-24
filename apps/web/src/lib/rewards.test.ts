import { LEARNER_REWARDS } from "@polyglot/core/rewards";
import { describe, expect, it } from "vitest";
import { nextReward } from "./rewards";

describe("nextReward", () => {
  it("leads to the first thing the learner does not have, whatever their days are now", () => {
    expect(nextReward(LEARNER_REWARDS, [])?.id).toBe("sock");
    expect(nextReward(LEARNER_REWARDS, ["sock", "potato"])?.id).toBe("cactus");
  });

  it("has nothing more to offer once everything is earned", () => {
    expect(
      nextReward(
        LEARNER_REWARDS,
        LEARNER_REWARDS.map(({ id }) => id),
      ),
    ).toBeNull();
  });
});
