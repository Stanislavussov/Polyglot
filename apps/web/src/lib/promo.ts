import { t } from "../vue/i18n";
import type { PlanInfo } from "./types";

const PROMO_PAGE = "/promo/";

export function featureNames(features: readonly string[]): string {
  return features.map((feature) => t(`web.plan.feature.${feature}`)).join(", ");
}

/** What a gift opens, with its daily number where it has one. */
export function giftNames({ features, limits }: Pick<PlanInfo["personal"][number], "features" | "limits">): string {
  return features
    .map((id) => {
      const feature = t(`web.plan.feature.${id}`);
      const count = limits?.[id]?.count;
      return count === undefined ? feature : t("web.plan.perDay", { feature, count });
    })
    .join(", ");
}

/** The code in the address of the promo page, or null for any other address. */
export function promoCodeIn(path: string): string | null {
  const url = new URL(path, "https://site.invalid");
  return url.pathname === PROMO_PAGE ? url.searchParams.get("code")?.trim() || null : null;
}
