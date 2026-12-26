import { formatPlanPrice } from "@polyglot/core/plan-price";
import { ApiError } from "./api";
import { lang, t } from "./i18n";
import type { WelcomeOffer } from "./types";

const MINUTE = 60_000;

/** The last minute it holds, as a person says it: "until 23:59" today, never "until 00:00" of tomorrow. */
export function offerDeadline(endsAt: string, now = new Date()): string {
  const last = new Date(new Date(endsAt).getTime() - MINUTE);
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  if (last.toDateString() === now.toDateString()) {
    return t("web.offer.today", { time: last.toLocaleTimeString(lang.value, time) });
  }
  return t("web.offer.until", { date: last.toLocaleString(lang.value, { day: "numeric", month: "long", ...time }) });
}

export const offerButton = ({ firstMonthCents }: WelcomeOffer): string =>
  t("web.offer.buy", { price: formatPlanPrice(firstMonthCents) });

export const isOfferEnded = (error: unknown): boolean => error instanceof ApiError && error.code === "offer_ended";
