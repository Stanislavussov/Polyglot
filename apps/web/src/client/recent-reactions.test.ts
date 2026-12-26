import { beforeEach, describe, expect, it } from "vitest";
import { createRecentReactions, type RecentReactions } from "./recent-reactions";

describe("quick reactions", () => {
  let reactions: RecentReactions;
  beforeEach(() => {
    let kept: string | null = null;
    reactions = createRecentReactions({
      storage: {
        get: () => kept,
        set(_, value) {
          kept = value;
          return true;
        },
      },
    });
  });

  it("offers the usual five to someone who never reacted", () => {
    expect(reactions.quick()).toEqual(["👍", "😂", "🤯", "😮", "❤️"]);
  });

  it("puts the last used first, each once, and keeps five", () => {
    reactions.remember("🦊");
    reactions.remember("😂");
    reactions.remember("🦊");
    expect(reactions.quick()).toEqual(["🦊", "😂", "👍", "🤯", "😮"]);
  });

  it("falls back to the usual five when what was kept is broken", () => {
    reactions = createRecentReactions({ storage: { get: () => "{", set: () => false } });
    reactions.remember("🦊");
    expect(reactions.quick()).toEqual(["👍", "😂", "🤯", "😮", "❤️"]);
  });
});
