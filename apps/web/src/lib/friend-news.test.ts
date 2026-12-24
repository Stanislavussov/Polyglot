import { afterEach, describe, expect, it } from "vitest";
import { friendNews, newsLabel } from "./friend-news";
import { me } from "./me-store";
import type { Me } from "./types";

describe("the count of news from friends on the menu", () => {
  afterEach(() => {
    me.value = null;
  });

  it("adds up everything that waits, and is nothing before the learner is known", () => {
    expect(friendNews.value).toBe(0);
    me.value = { friendRequests: 1, newWords: 2, dictionaryInvites: 3 } as Me;
    expect(friendNews.value).toBe(6);
  });

  it("stays short however much has come", () => {
    expect(newsLabel(7)).toBe("7");
    expect(newsLabel(120)).toBe("99+");
  });
});
