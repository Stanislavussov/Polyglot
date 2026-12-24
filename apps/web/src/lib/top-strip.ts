import type { PageName } from "./types";

export type TopStripNews = "gift" | "reward" | "install" | null;

/**
 * What the strip above a page may say. Silence is the default: a gift just earned is announced once, wherever the
 * learner is, because the server hands it over only once; the install offer waits for the start page.
 */
export function topStripNews(state: {
  page: PageName;
  gift: string | null;
  rewards: boolean;
  installOffer: boolean;
}): TopStripNews {
  if (state.gift) return "gift";
  // The Progress page shows them itself.
  if (state.rewards && state.page !== "progress") return "reward";
  return state.installOffer && state.page === "translate" ? "install" : null;
}
