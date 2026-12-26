/** What the coins of the run buy. Kept on this device, like the rest of the run (store.ts). */

export type BagItem = "life" | "hint" | "shield";
export type ShopItem = BagItem | "trail";
export type Bag = Readonly<Record<BagItem, number>>;

export interface Wallet {
  coins: number;
  bag: Bag;
  /** How many of the trails are bought. */
  trail: number;
}

export const SHOP: readonly ShopItem[] = ["hint", "shield", "life", "trail"];
/** Without lives a spare one does nothing: it is not sold then, and those bought stay in the bag. */
export const goodsFor = (threeLives: boolean): readonly ShopItem[] =>
  threeLives ? SHOP : SHOP.filter((item) => item !== "life");
/** One of each helper to try before anything is bought. */
export const FIRST_BAG: Bag = { life: 1, hint: 1, shield: 0 };

/** Played by the test's runner (2026-12-26), a run at B1 brings about 320 coins with six right words of ten, 450 with eight, 560 with all; with three lives 100, 310 and 560. */
const PRICE: Bag = { hint: 50, shield: 80, life: 150 };
const MOST = 5;
/** Bought one after another, each brighter than the last: something to save for once there are helpers enough. */
export const TRAILS = [800, 2000, 4000] as const;

/** Null when there is no more to buy of it. */
export function priceOf({ bag, trail }: Wallet, item: ShopItem): number | null {
  if (item === "trail") return TRAILS[trail] ?? null;
  return bag[item] < MOST ? PRICE[item] : null;
}

/** Null when it cannot be bought. */
export function buy(wallet: Wallet, item: ShopItem): Wallet | null {
  const price = priceOf(wallet, item);
  const { coins, bag, trail } = wallet;
  if (price === null || price > coins) return null;
  const left = coins - price;
  return item === "trail"
    ? { coins: left, bag, trail: trail + 1 }
    : { coins: left, bag: { ...bag, [item]: bag[item] + 1 }, trail };
}

export const spend = (bag: Bag, item: BagItem): Bag => ({ ...bag, [item]: Math.max(0, bag[item] - 1) });
