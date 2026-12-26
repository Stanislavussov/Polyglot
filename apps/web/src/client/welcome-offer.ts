import { formatPlanPrice } from "@polyglot/core/plan-price";
import { isApiError } from "../lib/api-error";
import type { WelcomeOffer } from "../lib/types";
import type { Language } from "./language";

const MINUTE = 60_000;

/** The last minute it holds, as a person says it: "until 23:59" today, never "until 00:00" of tomorrow. */
export function offerDeadline({ code, t }: Pick<Language, "code" | "t">, endsAt: string, now = new Date()): string {
  const last = new Date(new Date(endsAt).getTime() - MINUTE);
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  if (last.toDateString() === now.toDateString()) {
    return t("web.offer.today", { time: last.toLocaleTimeString(code(), time) });
  }
  return t("web.offer.until", { date: last.toLocaleString(code(), { day: "numeric", month: "long", ...time }) });
}

export const offerButton = ({ t }: Pick<Language, "t">, { firstMonthCents }: WelcomeOffer): string =>
  t("web.offer.buy", { price: formatPlanPrice(firstMonthCents) });

export const isOfferEnded = (error: unknown): boolean => isApiError(error) && error.code === "offer_ended";
