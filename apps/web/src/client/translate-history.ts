import type { TranslateResult } from "../lib/types";
import { wordKey } from "./card-save";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

const SIZE = 10;
const KEY = "polyglot.translate.history";

function isStored(value: unknown): value is TranslateResult {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<TranslateResult>;
  return (
    typeof candidate.original === "string" &&
    Array.isArray(candidate.translations) &&
    Array.isArray(candidate.targetLangs)
  );
}

function kept(storage: DeviceStorage): TranslateResult[] {
  try {
    const parsed: unknown = JSON.parse(storage.get(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isStored).slice(0, SIZE) : [];
  } catch {
    return [];
  }
}

/** The last words translated on this device, the latest first. With the storage off they last as long as the page. */
export interface TranslateHistory extends Store<{ items: TranslateResult[] }> {
  load: () => void;
  remember: (card: TranslateResult) => void;
  /** Keeps the copy of this word in step with the card. */
  update: (card: TranslateResult, change: (item: TranslateResult) => TranslateResult) => void;
  forget: (card: TranslateResult) => void;
  clear: () => void;
}

export function createTranslateHistory({ storage }: { storage: DeviceStorage }): TranslateHistory {
  const { get, set, subscribe } = createStore<{ items: TranslateResult[] }>({ items: [] });
  function keep(items: TranslateResult[]): void {
    set({ items });
    storage.set(KEY, JSON.stringify(items));
  }
  const others = (card: TranslateResult) => get().items.filter((item) => wordKey(item) !== wordKey(card));
  return {
    get,
    subscribe,
    load: () => set({ items: kept(storage) }),
    // The signed card stays, so a word reopened from history can still be saved.
    remember: (card) => keep([card, ...others(card)].slice(0, SIZE)),
    update: (card, change) => keep(get().items.map((item) => (wordKey(item) === wordKey(card) ? change(item) : item))),
    forget: (card) => keep(others(card)),
    clear: () => keep([]),
  };
}
