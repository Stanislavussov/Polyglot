import type { PageName } from "./types";

export type TopStripNews = "reward" | "second-way" | "install" | null;

/**
 * What the strip above a page may say. Silence is the default: the advice and the install offer wait for the start
 * page, where not losing the account comes before installing the app.
 */
export function topStripNews(state: {
  page: PageName;
  rewards: boolean;
  secondWay: boolean;
  installOffer: boolean;
}): TopStripNews {
  // The Progress page shows them itself.
  if (state.rewards && state.page !== "progress") return "reward";
  if (state.page !== "translate") return null;
  if (state.secondWay) return "second-way";
  return state.installOffer ? "install" : null;
}
