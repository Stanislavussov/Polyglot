import { describe, expect, it } from "vitest";
import { shortCount, videoLength } from "./video-format";

describe("videoLength", () => {
  it("reads as a player shows it", () => {
    expect(videoLength(754)).toBe("12:34");
    expect(videoLength(3723)).toBe("1:02:03");
  });

  it("is nothing for an unknown length", () => {
    expect(videoLength(0)).toBeNull();
    expect(videoLength(null)).toBeNull();
  });
});

describe("shortCount", () => {
  it("shortens a big number", () => {
    expect(shortCount(1234567, "en")).toBe("1.2M");
    expect(shortCount(980, "en")).toBe("980");
  });
});
