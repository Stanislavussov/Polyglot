import { isApiError } from "../lib/api-error";
import { type ExploreNotice, exploreNotice } from "../lib/explore-notice";
import type { CardDetailsPart, TranslateResult } from "../lib/types";
import type { Api } from "./api";
import { createStore, type Store } from "./store";

/** The part about the source word; every other part is named by its language. */
export const SOURCE_PART = "source";

/** What a folded row shows until its text is here. */
export interface FoldState {
  busy: boolean;
  notice: ExploreNotice | null;
}

const FOLDED: FoldState = { busy: false, notice: null };

/** The card with one loaded part on it. */
function withDetails(card: TranslateResult, loaded: CardDetailsPart): TranslateResult {
  return {
    ...card,
    deferredDetails: (card.deferredDetails ?? []).filter((part) => part !== loaded.part),
    saveToken: loaded.saveToken,
    sourceUsage: loaded.sourceUsage ?? card.sourceUsage,
    translations: card.translations.map((shown) =>
      loaded.translation && shown.lang === loaded.translation.lang ? loaded.translation : shown,
    ),
  };
}

export interface CardDetails extends Store<{ folds: Record<string, FoldState | undefined> }> {
  /** Undefined when the row has all its text. */
  stateOf: (part: string) => FoldState | undefined;
  load: (part: string) => Promise<void>;
}

/** The folded rows of a translate card, each fetched the first time it is opened. */
export function createCardDetails(
  { api }: { api: Pick<Api, "cardDetails"> },
  options: {
    current: () => TranslateResult | null;
    /** Names the card on screen: an answer for one that has left it is dropped. */
    cardKey: () => unknown;
    /** The card on screen, with the part on it. */
    onLoaded: (card: TranslateResult) => void;
    /** The signed card is too old to ask with. */
    onExpired: () => void;
  },
): CardDetails {
  const { current, cardKey, onLoaded, onExpired } = options;
  const { get, set, subscribe } = createStore<ReturnType<CardDetails["get"]>>({ folds: {} });

  function stateOf(part: string): FoldState | undefined {
    if (!current()?.deferredDetails?.includes(part)) return undefined;
    return get().folds[`${cardKey()}:${part}`] ?? FOLDED;
  }

  async function load(part: string): Promise<void> {
    const card = current();
    if (!card?.saveToken || !stateOf(part) || stateOf(part)?.busy) return;
    const key = cardKey();
    const mark = (state: FoldState) => set({ folds: { ...get().folds, [`${key}:${part}`]: state } });
    mark({ busy: true, notice: null });
    try {
      const loaded = await api.cardDetails(card.saveToken, part);
      const now = current();
      if (now && cardKey() === key) onLoaded(withDetails(now, loaded));
      mark(FOLDED);
    } catch (error) {
      mark({ busy: false, notice: exploreNotice(error) });
      if (isApiError(error) && error.status === 403 && cardKey() === key) onExpired();
    }
  }

  return { get, subscribe, stateOf, load };
}
