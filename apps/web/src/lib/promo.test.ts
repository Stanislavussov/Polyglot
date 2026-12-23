import { describe, expect, it } from "vitest";
import { botPromoUrl, promoCodeIn } from "./promo";

describe("a promo code on its way through the sign-in", () => {
  it("is found in the address the login page returns to", () => {
    expect(promoCodeIn("/promo/?code=SPRING")).toBe("SPRING");
  });

  it.each(["/promo/", "/promo/?code=%20", "/translate/?code=SPRING"])("is absent from %s", (path) => {
    expect(promoCodeIn(path)).toBeNull();
  });

  it("goes to the bot as a start link", () => {
    expect(botPromoUrl("https://t.me/bot?start=login", "SPRING 26")).toBe("https://t.me/bot?start=promo_SPRING26");
  });
});
