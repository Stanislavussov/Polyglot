import { describe, expect, it } from "vitest";
import { promoCodeIn } from "./promo";

describe("a promo code on its way through the sign-in", () => {
  it("is found in the address the login page returns to", () => {
    expect(promoCodeIn("/promo/?code=SPRING")).toBe("SPRING");
  });

  it.each(["/promo/", "/promo/?code=%20", "/translate/?code=SPRING"])("is absent from %s", (path) => {
    expect(promoCodeIn(path)).toBeNull();
  });
});
