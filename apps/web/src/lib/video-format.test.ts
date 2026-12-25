import { describe, expect, it } from "vitest";
import { clockTime, shortCount, videoLength } from "./video-format";

describe("clockTime", () => {
  it("names a moment as a player shows it, the very start included", () => {
    expect(clockTime(0)).toBe("0:00");
    expect(clockTime(61)).toBe("1:01");
    expect(clockTime(3723)).toBe("1:02:03");
  });
});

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
