import { describe, expect, it } from "vitest";
import { fitWithin, pastedImage, smallestSendable } from "./report";

describe("fitWithin", () => {
  it("leaves a picture that already fits as it is", () => {
    expect(fitWithin(1170, 2532, 2560)).toEqual({ width: 1170, height: 2532 });
  });

  it("shrinks the longer side to the limit and keeps the proportions", () => {
    expect(fitWithin(5120, 2880, 2560)).toEqual({ width: 2560, height: 1440 });
    expect(fitWithin(1000, 4000, 2000)).toEqual({ width: 500, height: 2000 });
  });
});

describe("pastedImage", () => {
  const file = (name: string, type: string) => new File(["x"], name, { type });

  it("takes the first picture from what was pasted, so a screenshot can go straight in with Ctrl+V", () => {
    const shot = file("image.png", "image/png");
    expect(pastedImage([file("notes.txt", "text/plain"), shot])).toBe(shot);
  });

  it("finds nothing when no picture was pasted, so plain text pastes into the description as usual", () => {
    expect(pastedImage([file("notes.txt", "text/plain")])).toBeNull();
    expect(pastedImage([])).toBeNull();
  });
});

describe("smallestSendable", () => {
  const blob = (bytes: number, type: string) => new Blob([new Uint8Array(bytes)], { type });

  it("sends the compressed copy when it is lighter than the original", () => {
    const original = blob(2_000_000, "image/png");
    const compressed = blob(180_000, "image/webp");
    expect(smallestSendable([original, compressed], 3_000_000)).toBe(compressed);
  });

  it("keeps the original when compressing only made it heavier, as with a tiny flat screenshot", () => {
    const original = blob(40_000, "image/png");
    expect(smallestSendable([original, blob(60_000, "image/jpeg")], 3_000_000)).toBe(original);
  });

  it("never picks a type or a size the server refuses", () => {
    expect(smallestSendable([blob(10, "image/heic"), blob(4_000_000, "image/jpeg")], 3_000_000)).toBeNull();
  });
});
