import { describe, expect, it } from "vitest";
import { splitUsageNote } from "./sense-label";

describe("splitUsageNote", () => {
  it("takes the kind of use off the end, the way a dictionary marks it", () => {
    expect(splitUsageNote("great (slang)")).toEqual({ text: "great", note: "slang" });
    expect(splitUsageNote("  классный  ( разг. ) ")).toEqual({ text: "классный", note: "разг." });
  });

  it("leaves a plain hint whole", () => {
    expect(splitUsageNote("temperature")).toEqual({ text: "temperature", note: null });
  });

  it("keeps brackets that are part of the hint, not a note at its end", () => {
    expect(splitUsageNote("(of a person) calm")).toEqual({ text: "(of a person) calm", note: null });
    expect(splitUsageNote("(slang)")).toEqual({ text: "(slang)", note: null });
  });
});
