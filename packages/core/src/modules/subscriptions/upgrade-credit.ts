import { addOneMonth } from "./grant.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What the paid time from `from` to `end` is worth at `monthlyMinor` a month. Whole days, the one that has begun
 * included, so that the sum on the page does not change while somebody reads it.
 */
export function paidDaysWorth(from: Date, end: Date, monthlyMinor: number): number {
  let worth = 0;
  let start = from;
  while (addOneMonth(start) <= end) {
    worth += monthlyMinor;
    start = addOneMonth(start);
  }
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - start.getTime()) / DAY_MS));
  const daysInMonth = Math.round((addOneMonth(start).getTime() - start.getTime()) / DAY_MS);
  return worth + Math.floor((monthlyMinor * daysLeft) / daysInMonth);
}

/**
 * How many months a charge buys. One, unless the paid days it was reduced by are no longer worth `promised` when the
 * money comes: spent by another checkout, run out, or worth more than a price can be reduced by. A day's difference is
 * only the time it took to pay.
 */
export function monthsBought(monthlyMinor: number, promised: number, worthNow: number): number {
  const drift = worthNow - promised;
  return Math.abs(drift) <= Math.ceil(monthlyMinor / 28) ? 1 : 1 + drift / monthlyMinor;
}
