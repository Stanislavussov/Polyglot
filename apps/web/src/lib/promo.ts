import { t } from "./i18n";

const PROMO_PAGE = "/promo/";

export function featureNames(features: readonly string[]): string {
  return features.map((feature) => t(`web.plan.feature.${feature}`)).join(", ");
}

/** The code in the address of the promo page, or null for any other address. */
export function promoCodeIn(path: string): string | null {
  const url = new URL(path, "https://site.invalid");
  return url.pathname === PROMO_PAGE ? url.searchParams.get("code")?.trim() || null : null;
}
