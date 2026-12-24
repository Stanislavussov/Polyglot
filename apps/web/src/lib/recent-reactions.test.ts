import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { quickReactions, recentReactions, rememberReaction } from "./recent-reactions";

describe("quick reactions", () => {
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("offers the usual five to someone who never reacted", () => {
    expect(quickReactions(recentReactions())).toEqual(["👍", "😂", "🤯", "😮", "❤️"]);
  });

  it("puts the last used first, each once, and keeps five", () => {
    rememberReaction("🦊");
    rememberReaction("😂");
    rememberReaction("🦊");
    expect(quickReactions(recentReactions())).toEqual(["🦊", "😂", "👍", "🤯", "😮"]);
  });

  it("falls back to the usual five when the storage is broken or closed", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => "{",
      setItem: () => {
        throw new Error("closed");
      },
    });
    rememberReaction("🦊");
    expect(quickReactions(recentReactions())).toEqual(["👍", "😂", "🤯", "😮", "❤️"]);
  });
});
