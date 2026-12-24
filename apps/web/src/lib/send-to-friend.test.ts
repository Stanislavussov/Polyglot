import { describe, expect, it } from "vitest";
import { chooseWordUrl, friendToSendTo } from "./send-to-friend";

describe("choosing a word for a friend in the dictionary", () => {
  it("opens the dictionary for the friend it was opened from", () => {
    const url = new URL(chooseWordUrl(7), "https://site.invalid");
    expect(url.pathname).toBe("/dictionary/");
    expect(friendToSendTo(url.search)).toBe(7);
  });

  it("keeps the friend beside the dictionary's own filters", () => {
    expect(friendToSendTo("?q=haus&page=2&sendTo=7")).toBe(7);
  });

  it.each([
    "",
    "?sendTo=",
    "?sendTo=0",
    "?sendTo=-3",
    "?sendTo=1.5",
    "?sendTo=abc",
    "?sendTo=7x",
  ])("is the ordinary dictionary for %j", (search) => {
    expect(friendToSendTo(search)).toBeNull();
  });
});
