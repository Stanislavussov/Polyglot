import { describe, expect, it } from "vitest";
import { dealt } from "./topic-deal";

const topics = Array.from({ length: 14 }, (_, i) => i + 1);

describe("dealt", () => {
  it("shows six topics and then six others", () => {
    expect(dealt(topics, 0)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(dealt(topics, 1)).toEqual([7, 8, 9, 10, 11, 12]);
  });

  it("fills the last handful from the start, so every topic comes round and none is missed", () => {
    expect(dealt(topics, 2)).toEqual([13, 14, 1, 2, 3, 4]);
  });

  it("shows a short list whole, whatever the deal", () => {
    expect(dealt([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });
});
