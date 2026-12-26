import { describe, expect, it } from "vitest";
import { termsUrl } from "./legal";

describe("termsUrl", () => {
  it("opens the Czech terms for Czech and the English ones for every other language", () => {
    expect(termsUrl("cs")).toBe("https://polyglot.monster/cs/terms/");
    expect(termsUrl("en")).toBe("https://polyglot.monster/terms/");
    expect(termsUrl("kk")).toBe("https://polyglot.monster/terms/");
  });
});
