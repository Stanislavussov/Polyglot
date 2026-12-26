import type { SupportedLang } from "../i18n/index.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Civil Code § 1829: counted from the day after the purchase, so the last day is the purchase's date plus 14. */
const WITHDRAWAL_DAYS = 14;
/**
 * The button stays this much longer than the date we show. The last day counts to its midnight, and § 607 moves one that
 * falls on a weekend or a Czech holiday to the next working day, five days later at the most (Christmas).
 */
const LAST_DAY_SLACK = 6;
/** The seller's own clock: the one that decides which day a purchase was made on. */
export const SELLER_ZONE = "Europe/Prague";

/** The last of the 14 days. The refund after a withdrawal has the same 14 days. */
export function fourteenDaysAfter(date: Date): Date {
  return new Date(date.getTime() + WITHDRAWAL_DAYS * DAY_MS);
}

/** Purchases older than this can no longer be withdrawn from. */
export function oldestWithdrawable(now: Date): Date {
  return new Date(now.getTime() - (WITHDRAWAL_DAYS + LAST_DAY_SLACK) * DAY_MS);
}

export function sellerDate(date: Date, lang: SupportedLang): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: SELLER_ZONE }).format(date);
}
