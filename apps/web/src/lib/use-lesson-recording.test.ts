import { describe, expect, it } from "vitest";
import { placeLine } from "./use-lesson-recording";

const line = (turnId: number, at: number, role: "user" | "assistant" = "user") => ({
  turnId,
  role,
  text: `line ${turnId}`,
  mistakes: [],
  at,
});

describe("placeLine", () => {
  it("puts a line where it was said, even when its transcription came back late", () => {
    const shown = placeLine([line(1, 1000), line(3, 9000)], line(2, 4000, "assistant"));
    expect(shown.map((l) => l.turnId)).toEqual([1, 2, 3]);
  });

  it("shows a line sent twice only once", () => {
    expect(placeLine([line(1, 1000)], line(1, 1000))).toHaveLength(1);
  });
});
