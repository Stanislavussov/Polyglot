import { MAX_SHARED_WORDS } from "../lib/dictionary-limits";
import type { Dictionary, DictionaryItem } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const SEARCH_DEBOUNCE_MS = 300;

export interface AddWordsState {
  /** The dictionary the words are taken from. */
  sourceId: number | undefined;
  query: string;
  items: DictionaryItem[];
  total: number;
  page: number;
  loading: boolean;
  failed: boolean;
  saving: boolean;
  /** Kept while the learner searches and changes the source, so one visit can gather words from everywhere. */
  picked: ReadonlySet<number>;
}

export interface AddWords extends Store<AddWordsState> {
  open: (into: { dictionaryId: number; others: readonly Dictionary[] }) => void;
  close: () => void;
  stop: () => void;
  search: (text: string) => void;
  setSource: (id: number) => void;
  more: () => void;
  retry: () => void;
  toggle: (id: number) => void;
  add: () => Promise<void>;
}

/** Fills a dictionary from the learner's others. */
export function createAddWords(
  {
    api,
    language,
    toasts,
  }: { api: Pick<Api, "dictionary" | "addWords">; language: Pick<Language, "t">; toasts: Pick<Toasts, "done"> },
  onAdded: () => void,
): AddWords {
  const { get, set, subscribe } = createStore<AddWordsState>({
    sourceId: undefined,
    query: "",
    items: [],
    total: 0,
    page: 1,
    loading: false,
    failed: false,
    saving: false,
    picked: new Set(),
  });
  /** The dictionary being filled; null while the sheet is closed. */
  let into: number | null = null;
  // A stale answer must not replace a newer one when the learner types fast.
  let requestId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const shown = (): string => `${get().sourceId}:${get().query.trim()}`;
  let loaded = "";

  async function load(page: number): Promise<void> {
    if (into === null) return;
    loaded = shown();
    const id = ++requestId;
    set({ page, loading: true, failed: false, ...(page === 1 ? { items: [] } : {}) });
    const { query, sourceId } = get();
    try {
      const found = await api.dictionary({
        q: query.trim(),
        sort: "recent",
        page,
        dictionary: sourceId,
        notIn: into,
      });
      if (id === requestId) set({ items: [...get().items, ...found.items], total: found.total });
    } catch {
      if (id === requestId) set({ failed: true });
    } finally {
      if (id === requestId) set({ loading: false });
    }
  }

  function reload(delay: number): void {
    clearTimeout(timer);
    if (into === null || shown() === loaded) return;
    timer = setTimeout(() => void load(1), delay);
  }

  return {
    get,
    subscribe,
    open({ dictionaryId, others }) {
      clearTimeout(timer);
      into = dictionaryId;
      // The default dictionary holds every word.
      const source = others.find(({ isDefault }) => isDefault) ?? others[0];
      set({ picked: new Set(), query: "", sourceId: source?.id });
      void load(1);
    },
    close() {
      clearTimeout(timer);
      into = null;
    },
    stop: () => clearTimeout(timer),
    search(query) {
      set({ query });
      reload(SEARCH_DEBOUNCE_MS);
    },
    setSource(sourceId) {
      set({ sourceId });
      reload(0);
    },
    more() {
      if (!get().loading) void load(get().page + 1);
    },
    retry: () => void load(get().page),
    toggle(id) {
      const picked = new Set(get().picked);
      if (!picked.delete(id)) picked.add(id);
      set({ picked });
    },
    async add() {
      if (into === null) return;
      set({ saving: true });
      try {
        const { added, full } = await api.addWords(into, [...get().picked]);
        toasts.done(
          full
            ? language.t("web.shared.someWordsFull", { n: MAX_SHARED_WORDS })
            : language.t("web.dictionaries.addedCount", { n: added }),
        );
        onAdded();
      } catch {
        toasts.done(language.t("web.common.error"));
      } finally {
        set({ saving: false });
      }
    },
  };
}
