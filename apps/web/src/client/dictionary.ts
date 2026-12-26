import { isApiError } from "../lib/api-error";
import { MAX_SHARED_WORDS } from "../lib/dictionary-limits";
import { sendFailure } from "../lib/send-failure";
import { friendToSendTo, SEND_TO_PARAM } from "../lib/send-to-friend";
import type { Dictionary, DictionaryFilterState, DictionaryItem, DictionaryPage, DictionarySort } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Clipboard, Haptics, Pages } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

const SEARCH_DEBOUNCE_MS = 300;
const UNDO_WINDOW_MS = 6000;

const FILTER_KEYS = ["type", "difficulty", "review"] as const;
/** Every filter with its values in the order they are offered, and what each is called. */
const FILTERS: Record<keyof DictionaryFilterState, Record<string, string>> = {
  type: {
    word: "web.dictionary.typeWord",
    phrase: "web.dictionary.typePhrase",
    sentence: "web.dictionary.typeSentence",
  },
  difficulty: {
    hard: "web.dictionary.difficulty.hard",
    normal: "web.dictionary.difficulty.normal",
    easy: "web.dictionary.difficulty.easy",
  },
  review: { due: "web.dictionary.reviewDue", new: "web.dictionary.reviewNew", learned: "web.dictionary.reviewLearned" },
};
const NO_FILTERS: DictionaryFilterState = { type: "", difficulty: "", review: "" };

/** What the list shows: all of it stands in the address, so a reload or a shared link keeps the same view. */
export interface DictionaryView {
  query: string;
  sort: DictionarySort;
  page: number;
  filters: DictionaryFilterState;
  /** Null is the default dictionary, as the bot's /dictionary opens it. */
  dictionaryId: number | null;
  /** The friend a word is being picked for; null when the dictionary is simply open. */
  sendTo: number | null;
}

export interface DictionaryState extends DictionaryView {
  dictionaries: Dictionary[];
  friendName: string | null;
  data: DictionaryPage | null;
  loading: boolean;
  failed: boolean;
  /** Something done to a word did not work out. */
  actionFailed: boolean;
  /** A text key. */
  notice: string | null;
  /** Where a word was put, already in the learner's language. */
  placed: string;
  /** The word whose card is open. */
  openId: number | null;
  /** Taken out, with the undo still on offer. */
  removed: ReadonlySet<number>;
  busy: ReadonlySet<number>;
  /** Goes up when another list has come at the learner's wish: it is read from its top. */
  turned: number;
}

export function dictionaryViewIn(search: string): DictionaryView {
  const params = new URLSearchParams(search);
  const filter = (key: keyof DictionaryFilterState): string => {
    const value = params.get(key) ?? "";
    return Object.hasOwn(FILTERS[key], value) ? value : "";
  };
  const dictionary = Number.parseInt(params.get("dict") ?? "", 10);
  return {
    query: params.get("q") ?? "",
    sort: params.get("sort") === "alpha" ? "alpha" : "recent",
    page: Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1),
    filters: {
      type: filter("type"),
      difficulty: filter("difficulty"),
      review: filter("review"),
    } as DictionaryFilterState,
    dictionaryId: dictionary > 0 ? dictionary : null,
    sendTo: friendToSendTo(search),
  };
}

/** The address of what is shown, with its "?"; empty for the plain dictionary. */
export function dictionarySearch({ query, sort, page, filters, dictionaryId, sendTo }: DictionaryView): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  if (sort !== "recent") params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  if (dictionaryId !== null) params.set("dict", String(dictionaryId));
  if (sendTo !== null) params.set(SEND_TO_PARAM, String(sendTo));
  for (const key of FILTER_KEYS) if (filters[key]) params.set(key, filters[key]);
  const search = params.toString();
  return search ? `?${search}` : "";
}

/** The filters that are on, each with its text key. */
export function activeFilters({ filters }: Pick<DictionaryView, "filters">) {
  return FILTER_KEYS.flatMap((key) => {
    const value = filters[key];
    return value ? [{ key, label: FILTERS[key][value] ?? value }] : [];
  });
}

const pagesOf = ({ total, pageSize }: DictionaryPage): number => Math.max(1, Math.ceil(total / pageSize));
export const pageCount = ({ data }: DictionaryState): number => (data ? pagesOf(data) : 1);

/** The learner's dictionaries but the one on screen. */
export function otherDictionaries({ dictionaries, data }: DictionaryState): Dictionary[] {
  return dictionaries.filter((one) => one.id !== data?.dictionary.id);
}
export function isShared({ dictionaries, data }: DictionaryState): boolean {
  return dictionaries.some((one) => one.shared && one.id === data?.dictionary.id);
}
export function canAddWords(state: DictionaryState): boolean {
  const { data, query, sendTo } = state;
  return !data?.dictionary.isDefault && !query.trim() && sendTo === null && otherDictionaries(state).length > 0;
}
export const friendPage = ({ sendTo }: DictionaryState): string => `/friends/words/?with=${sendTo}`;

export interface DictionaryScreen extends Store<DictionaryState> {
  start: () => void;
  stop: () => void;
  search: (text: string) => void;
  toggleSort: () => void;
  turnPage: (by: 1 | -1) => void;
  setFilter: (key: keyof DictionaryFilterState, value: string) => void;
  resetFilters: () => void;
  select: (dictionaryId: number) => void;
  /** One was made, renamed or deleted; `selectId` is the one to show now. */
  dictionariesChanged: (selectId: number | null) => void;
  loadDictionaries: () => Promise<void>;
  wordsAdded: () => void;
  openEntry: (id: number) => void;
  closeEntry: () => void;
  showNotice: (key: string) => void;
  place: (item: DictionaryItem, to: number, move: boolean) => Promise<void>;
  remove: (item: DictionaryItem) => Promise<void>;
  undo: (item: DictionaryItem) => Promise<void>;
  send: (item: DictionaryItem) => Promise<void>;
  copy: (item: DictionaryItem) => Promise<void>;
}

export function createDictionary(
  ports: {
    api: Pick<
      Api,
      "dictionary" | "dictionaries" | "placeEntry" | "removeEntry" | "restoreEntry" | "friends" | "sendWord"
    >;
    language: Pick<Language, "t">;
    toasts: Pick<Toasts, "done">;
    haptics: Haptics;
    clipboard: Clipboard;
    pages: Pages;
  },
  view: DictionaryView,
): DictionaryScreen {
  const { api, language, toasts, haptics, clipboard, pages } = ports;
  const { get, set, subscribe } = createStore<DictionaryState>({
    ...view,
    dictionaries: [],
    friendName: null,
    data: null,
    loading: false,
    failed: false,
    actionFailed: false,
    notice: null,
    placed: "",
    openId: null,
    removed: new Set(),
    busy: new Set(),
    turned: 0,
  });
  const { t } = language;

  let searching: ReturnType<typeof setTimeout> | undefined;
  const undoTimers = new Map<number, ReturnType<typeof setTimeout>>();
  // A stale response must not overwrite a newer one when the learner types fast.
  let requestId = 0;
  let turning = false;

  async function load(): Promise<void> {
    const id = ++requestId;
    set({ loading: true, failed: false });
    const { query, sort, page, dictionaryId, filters } = get();
    try {
      const next = await api.dictionary({
        q: query.trim(),
        sort,
        page,
        dictionary: dictionaryId ?? undefined,
        ...filters,
      });
      if (id !== requestId) return;
      // A page past the end (an old link, the last row of the last page removed) falls back to the last one.
      if (get().page > pagesOf(next)) return turnTo(pagesOf(next));
      set({ data: next });
      if (turning) {
        turning = false;
        set({ turned: get().turned + 1 });
      }
    } catch (error) {
      if (id !== requestId) return;
      // A dictionary deleted in the bot, or a stale link: fall back to the default one.
      if (isApiError(error) && error.status === 404 && get().dictionaryId !== null) {
        set({ dictionaryId: null });
        return void load();
      }
      set({ failed: true });
    } finally {
      if (id === requestId) set({ loading: false });
    }
  }

  function turnTo(page: number): void {
    turning = true;
    set({ page });
    void load();
  }

  async function loadDictionaries(): Promise<void> {
    try {
      set({ dictionaries: (await api.dictionaries()).items });
    } catch {
      // The list still works without the switcher.
    }
  }

  async function loadFriend(): Promise<void> {
    const { sendTo } = get();
    if (sendTo === null) return;
    try {
      const friend = (await api.friends()).items.find((person) => person.id === sendTo && person.state === "friend");
      if (friend) return set({ friendName: friend.nickname });
    } catch {
      // Only the name is missing: the word can still be sent.
      return;
    }
    toasts.done(t("web.friends.gone"));
    set({ sendTo: null });
  }

  function mark(what: "removed" | "busy", id: number, on: boolean): void {
    const next = new Set(get()[what]);
    if (on) next.add(id);
    else next.delete(id);
    set({ [what]: next });
  }

  // Once the undo window closes the row leaves the list and the total follows.
  function finalize(id: number): void {
    undoTimers.delete(id);
    mark("removed", id, false);
    const { data } = get();
    if (!data?.items.some((item) => item.id === id)) return;
    const left = { ...data, items: data.items.filter((item) => item.id !== id), total: Math.max(0, data.total - 1) };
    set({ data: left });
    // The switcher's counts are the dictionary's size: refresh them, and refill a page that ran empty.
    void loadDictionaries();
    if (left.items.length === 0 && left.total > 0) void load();
  }
  const offerUndo = (id: number): void =>
    void undoTimers.set(
      id,
      setTimeout(() => finalize(id), UNDO_WINDOW_MS),
    );

  /** One thing at a time to one word. */
  async function change(id: number, action: () => Promise<void>, onFailed?: () => void): Promise<void> {
    if (get().busy.has(id)) return;
    set({ actionFailed: false });
    mark("busy", id, true);
    try {
      await action();
    } catch {
      set({ actionFailed: true });
      onFailed?.();
    } finally {
      mark("busy", id, false);
    }
  }

  function setFilters(filters: DictionaryFilterState): void {
    set({ filters });
    turnTo(1);
  }

  return {
    get,
    subscribe,
    start() {
      void load();
      void loadDictionaries();
      void loadFriend();
    },
    stop() {
      clearTimeout(searching);
      for (const timer of undoTimers.values()) clearTimeout(timer);
    },
    search(query) {
      set({ query });
      clearTimeout(searching);
      searching = setTimeout(() => (get().page === 1 ? void load() : turnTo(1)), SEARCH_DEBOUNCE_MS);
    },
    toggleSort() {
      set({ sort: get().sort === "alpha" ? "recent" : "alpha" });
      turnTo(1);
    },
    turnPage: (by) => turnTo(get().page + by),
    setFilter: (key, value) => setFilters({ ...get().filters, [key]: value }),
    resetFilters: () => setFilters(NO_FILTERS),
    select(dictionaryId) {
      set({ dictionaryId, placed: "" });
      turnTo(1);
    },
    dictionariesChanged(dictionaryId) {
      void loadDictionaries();
      set({ dictionaryId, placed: "" });
      turnTo(1);
    },
    loadDictionaries,
    wordsAdded() {
      void loadDictionaries();
      turnTo(1);
    },
    openEntry: (openId) => set({ openId }),
    closeEntry() {
      if (get().openId === null) return;
      set({ openId: null });
      // A star changed in the card may move the word out of a difficulty filter; the list has to say so.
      if (activeFilters(get()).length > 0) void load();
    },
    showNotice: (notice) => set({ notice }),
    place: (item, to, move) =>
      change(item.id, async () => {
        const target = await api.placeEntry(item.id, to, move ? get().data?.dictionary.id : undefined);
        const said = move ? "web.dictionaries.moved" : "web.dictionaries.added";
        set({ placed: t(said, { name: target.name, word: item.original }) });
        if (target.full) toasts.done(t("web.shared.wordsFull", { n: MAX_SHARED_WORDS }));
        if (move) finalize(item.id);
        void loadDictionaries();
      }),
    remove: (item) =>
      change(item.id, async () => {
        await api.removeEntry(item.id, get().data?.dictionary.id);
        mark("removed", item.id, true);
        offerUndo(item.id);
      }),
    undo(item) {
      if (!get().busy.has(item.id)) clearTimeout(undoTimers.get(item.id));
      return change(
        item.id,
        async () => {
          await api.restoreEntry(item.id, get().data?.dictionary.id);
          undoTimers.delete(item.id);
          mark("removed", item.id, false);
        },
        () => offerUndo(item.id),
      );
    },
    async send(item) {
      const { sendTo, busy } = get();
      // One word a visit: a second tap before the friend's page opens must not send another.
      if (sendTo === null || busy.size > 0) return;
      mark("busy", item.id, true);
      try {
        await api.sendWord(sendTo, { entryId: item.id });
      } catch (error) {
        toasts.done(t(sendFailure(error)));
        mark("busy", item.id, false);
        return;
      }
      haptics.play("success");
      // Replaced, so Back from the friend's page does not offer to send again.
      pages.replace(friendPage(get()));
    },
    async copy({ original, translations }) {
      const text = `${original} — ${translations.map((one) => `${one.lang}: ${one.text}`).join("; ")}`;
      try {
        await clipboard.write(text);
      } catch {
        toasts.done(t("web.translate.copyFailed"));
        return;
      }
      haptics.play("success");
      toasts.done(t("web.dictionary.copied"));
    },
  };
}
