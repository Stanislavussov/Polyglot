import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({ me: vi.fn() }));
vi.mock("./api", () => ({ api: server }));

import { friendNews, newsLabel, refreshFriendNews } from "./friend-news";
import { me } from "./me-store";
import type { Me } from "./types";

const learner = (news: Partial<Me> = {}): Me => ({
  id: 1,
  username: "Ann",
  plan: "free",
  onboarded: true,
  interfaceLang: "en",
  profile: null,
  showsProgress: false,
  friendRequests: 0,
  newWords: 0,
  dictionaryInvites: 0,
  features: { progress: true, talk: false, liveTalk: false },
  ...news,
});

/**
 * Spec — the mark in the menu that something came from friends.
 * 1. It counts friend requests, unseen words and dictionary invitations together; nobody signed in means none.
 * 2. Coming back to the app brings the counts up to date, and nothing else about the learner: a change the page is
 *    still saving must not be taken back.
 * 3. A failed refresh keeps what is known.
 */
describe("news from friends", () => {
  beforeEach(() => {
    me.value = null;
    server.me.mockReset();
  });

  it("adds up everything that waits", () => {
    expect(friendNews.value).toBe(0);
    me.value = learner({ friendRequests: 1, newWords: 2, dictionaryInvites: 3 });
    expect(friendNews.value).toBe(6);
  });

  it("brings only the counts up to date", async () => {
    me.value = learner({ showsProgress: true });
    server.me.mockResolvedValue(learner({ newWords: 2, showsProgress: false }));
    await refreshFriendNews();
    expect(friendNews.value).toBe(2);
    expect(me.value?.showsProgress).toBe(true);
  });

  it("keeps the known counts when the server does not answer", async () => {
    me.value = learner({ newWords: 1 });
    server.me.mockRejectedValue(new Error("offline"));
    await refreshFriendNews();
    expect(friendNews.value).toBe(1);
  });

  it("stays short however much has come", () => {
    expect(newsLabel(7)).toBe("7");
    expect(newsLabel(120)).toBe("99+");
  });
});
