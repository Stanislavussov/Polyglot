import { describe, expect, it } from "vitest";
import { COMPOSER_MODES, composerMode } from "./composer-modes";

describe("what the translate box can do", () => {
  it("offers translate, the mentor and the grammar check, translate first", () => {
    expect(COMPOSER_MODES.map((option) => option.mode)).toEqual(["translate", "mentor", "grammar"]);
  });

  it("names each mode the way its own page is named", () => {
    expect(composerMode("mentor").label).toBe("web.learn.mentor");
    expect(composerMode("grammar").label).toBe("web.learn.grammar");
  });
});
