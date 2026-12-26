import { describe, expect, it } from "vitest";
import { buy, FIRST_BAG, goodsFor, priceOf, SHOP, spend, TRAILS, type Wallet } from "./shop";

/**
 * Spec:
 * - Buying takes the price off the coins and puts one more into the bag; never on credit, never past the most one can hold.
 * - Trails are bought one after another until the last one.
 * - A spare life is sold only to who plays with three lives: in any other run it would do nothing.
 * - Spending takes one away and never goes below none.
 */
const wallet = (more: Partial<Wallet> = {}): Wallet => ({ coins: 10_000, bag: FIRST_BAG, trail: 0, ...more });

describe("the shop of the run", () => {
  it.each(["hint", "shield", "life"] as const)("sells %s for its price until the bag is full", (item) => {
    let now = wallet();
    for (let price = priceOf(now, item); price !== null; price = priceOf(now, item)) {
      const next = buy(now, item);
      expect(next).toEqual({ ...now, coins: now.coins - price, bag: { ...now.bag, [item]: now.bag[item] + 1 } });
      now = next ?? now;
    }
    expect(now.bag[item]).toBe(5);
    expect(buy(now, item)).toBeNull();
  });

  it("sells nothing on credit", () => {
    for (const item of SHOP) {
      const price = priceOf(wallet(), item) ?? 0;
      expect(buy(wallet({ coins: price - 1 }), item)).toBeNull();
      expect(buy(wallet({ coins: price }), item)?.coins).toBe(0);
    }
  });

  it("sells the trails one after another", () => {
    let now: Wallet | null = wallet();
    for (const price of TRAILS) {
      expect(priceOf(now as Wallet, "trail")).toBe(price);
      now = buy(now as Wallet, "trail");
    }
    expect(now?.trail).toBe(TRAILS.length);
    expect(priceOf(now as Wallet, "trail")).toBeNull();
  });

  it("offers a spare life only for runs with three lives", () => {
    expect(goodsFor(true)).toEqual(SHOP);
    expect(goodsFor(false)).toEqual(["hint", "shield", "trail"]);
  });

  it("spends one at a time and never more than there is", () => {
    expect(spend(FIRST_BAG, "hint").hint).toBe(0);
    expect(spend(FIRST_BAG, "shield").shield).toBe(0);
  });
});
