import { ref } from "vue";
import { api } from "../platform/api";
import { ApiError } from "./api-error";
import { type ExploreNotice, exploreNotice } from "./explore-notice";
import type { CardDetailsPart, TranslateResult } from "./types";

/** The part about the source word; every other part is named by its language. */
export const SOURCE_PART = "source";

/** What a folded row shows until its text is here. */
export interface FoldState {
  busy: boolean;
  notice: ExploreNotice | null;
}

/** The card with one loaded part on it. */
export function withDetails(card: TranslateResult, loaded: CardDetailsPart): TranslateResult {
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

/**
 * The folded rows of a translate card, each fetched the first time it is opened. `current` is the card on screen;
 * `onLoaded` gets it back with the part on it.
 */
export function useCardDetails(options: {
  current: () => TranslateResult | null;
  /** Names the card on screen: an answer for one that has left it is dropped. */
  cardKey: () => unknown;
  onLoaded: (card: TranslateResult) => void;
  /** The signed card is too old to ask with. */
  onExpired: () => void;
}) {
  const states = ref<Record<string, FoldState>>({});

  /** Undefined when the row has all its text. */
  function stateOf(part: string): FoldState | undefined {
    if (!options.current()?.deferredDetails?.includes(part)) return undefined;
    return states.value[`${options.cardKey()}:${part}`] ?? { busy: false, notice: null };
  }

  async function load(part: string): Promise<void> {
    const card = options.current();
    if (!card?.saveToken || !stateOf(part) || stateOf(part)?.busy) return;
    const key = options.cardKey();
    const slot = `${key}:${part}`;
    states.value[slot] = { busy: true, notice: null };
    try {
      const loaded = await api.cardDetails(card.saveToken, part);
      const now = options.current();
      if (now && options.cardKey() === key) options.onLoaded(withDetails(now, loaded));
      delete states.value[slot];
    } catch (error) {
      states.value[slot] = { busy: false, notice: exploreNotice(error) };
      if (error instanceof ApiError && error.status === 403 && options.cardKey() === key) options.onExpired();
    }
  }

  return { stateOf, load };
}

export type CardDetails = ReturnType<typeof useCardDetails>;
