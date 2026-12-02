import { describe, expect, it } from "vitest";
import { pastedText } from "./clipboard-paste";

describe("pasting into the text box", () => {
  it("drops the blank lines and spaces that copying drags along", () => {
    expect(pastedText("  hola mundo \n\n", 500)).toBe("hola mundo");
  });

  it("cuts a long copy to what the box accepts", () => {
    expect(pastedText("abcdef", 4)).toBe("abcd");
  });

  it("gives nothing for an empty clipboard", () => {
    expect(pastedText("   ", 500)).toBe("");
  });
});
