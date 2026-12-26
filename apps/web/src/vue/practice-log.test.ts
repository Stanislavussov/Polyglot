import { describe, expect, it } from "vitest";
import { modeOfPage } from "./practice-log";

describe("the mode a page counts as practice", () => {
  it("counts a game, but not the pages that only list modes", () => {
    expect(modeOfPage("snake")).toBe("snake");
    expect(modeOfPage("learn")).toBeNull();
    expect(modeOfPage("games")).toBeNull();
  });
});
