/**
 * Spec — what people paste as "the channel": its address in any of YouTube's forms, with a tab or a tail, from a phone,
 * without https, or the bare @name. Anything not on youtube.com is no channel.
 */
import { describe, expect, it } from "vitest";
import { channelPageUrl } from "../channel-link.js";

describe("channelPageUrl", () => {
  it.each([
    ["https://www.youtube.com/@Kurzgesagt", "https://www.youtube.com/@Kurzgesagt"],
    [" https://m.youtube.com/@Kurzgesagt/videos?si=abc ", "https://www.youtube.com/@Kurzgesagt"],
    ["youtube.com/c/inanutshell", "https://www.youtube.com/c/inanutshell"],
    [
      "https://www.youtube.com/channel/UCsXVk37bltHxD1rDPwtNM8Q/about",
      "https://www.youtube.com/channel/UCsXVk37bltHxD1rDPwtNM8Q",
    ],
    ["@Kurzgesagt", "https://www.youtube.com/@Kurzgesagt"],
  ])("reads %s", (typed, page) => {
    expect(channelPageUrl(typed)).toBe(page);
  });

  it.each([
    "https://example.com/@Kurzgesagt",
    "https://youtube.com.evil.com/@a",
    "https://www.youtube.com/",
    "science",
    "",
  ])("finds no channel in %j", (typed) => {
    expect(channelPageUrl(typed)).toBeNull();
  });
});
