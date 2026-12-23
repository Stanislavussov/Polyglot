import { describe, expect, it } from "vitest";
import { formatPlanPrice, PLAN_CURRENCY } from "./plan-price.js";

/**
 * @business One currency for every place that names or charges a plan's price.
 *
 * Spec:
 * - Plans are priced in euros: the card shop refuses USD.
 * - A whole amount reads without cents, anything else with two digits.
 */
describe("plan price", () => {
  it("is in euros", () => {
    expect(PLAN_CURRENCY).toBe("EUR");
  });

  it("drops the cents of a whole amount and keeps two digits otherwise", () => {
    expect([500, 1000, 1050, 499].map(formatPlanPrice)).toEqual(["€5", "€10", "€10.50", "€4.99"]);
  });
});
