import { beforeEach, describe, expect, it } from "vitest";
import { friendNews, newsLabel } from "./friend-news";
import { me } from "./me-store";
import type { Me } from "./types";

const learner = (news: Partial<Me> = {}): Me => ({
  id: 1,
  username: "Ann",
  plan: "free",
  planLabel: "Free",
  onboarded: true,
  interfaceLang: "en",
  profile: null,
  showsProgress: false,
  friendRequests: 0,
  newWords: 0,
  newReactions: 0,
  dictionaryInvites: 0,
  climbAsks: 0,
  features: { progress: true },
  ...news,
});

/**
 * Spec — the mark in the menu that something came from friends.
 * 1. It counts friend requests, unseen words and reactions, and dictionary invitations together; nobody signed in means none.
 * 2. A large count stays short.
 */
describe("news from friends", () => {
  beforeEach(() => {
    me.value = null;
  });

  it("adds up everything that waits", () => {
    expect(friendNews.value).toBe(0);
    me.value = learner({ friendRequests: 1, newWords: 2, newReactions: 4, dictionaryInvites: 3 });
    expect(friendNews.value).toBe(10);
  });

  it("stays short however much has come", () => {
    expect(newsLabel(7)).toBe("7");
    expect(newsLabel(120)).toBe("99+");
  });
});
