/**
 * Spec — what learners recommend to each other: a channel one of them added, or one of ours that at least one likes.
 * The most liked come first; a recommended channel is not repeated in its own group, and an emptied group is gone.
 */
import { describe, expect, it } from "vitest";
import { byLikes, recommendedChannels } from "../recommended.js";

const channel = (channelId: string) => ({ channelId });

describe("recommended", () => {
  it("raises the liked and leaves the rest in order", () => {
    const likes = new Map([
      ["c", 1],
      ["d", 3],
    ]);
    expect(byLikes(["a", "b", "c", "d"], likes, (id) => id)).toEqual(["d", "c", "a", "b"]);
    expect(byLikes([null, "c"], likes, (id) => id)).toEqual(["c", null]);
  });

  it("gathers the added and the liked, each once", () => {
    const groups = [
      { group: "life", creators: [channel("a"), channel("b")] },
      { group: "talk", creators: [channel("c")] },
    ];
    const likes = new Map([
      ["b", 1],
      ["c", 5],
    ]);
    expect(recommendedChannels([channel("new"), channel("c")], groups, likes)).toEqual({
      recommended: [channel("c"), channel("b"), channel("new")],
      rest: [{ group: "life", creators: [channel("a")] }],
    });
  });
});
