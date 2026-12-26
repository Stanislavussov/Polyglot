import { isApiError } from "../lib/api-error";
import type { ExtensionConnection, ExtensionHistoryPage, LookupSectionMode, LookupSections } from "../lib/types";
import type { Api } from "./api";
import type { BrowserExtension } from "./device-ports";
import type { Language } from "./language";
import { createStore, type Store } from "./store";

export type ConnectState = "idle" | "busy" | "done" | "failed";

export interface ExtensionConnect extends Store<{ state: ConnectState }> {
  /** True when the extension is connected. */
  connect: () => Promise<boolean>;
}

/** The extension opened the site with a challenge of its own and waits for the learner's word. */
export function createExtensionConnect(
  { api, extension }: { api: Pick<Api, "extensionCode">; extension: BrowserExtension },
  challenge: string,
): ExtensionConnect {
  const { get, set, subscribe } = createStore<{ state: ConnectState }>({ state: "idle" });
  return {
    get,
    subscribe,
    async connect() {
      set({ state: "busy" });
      try {
        const { code } = await api.extensionCode(challenge);
        set({ state: (await extension.take(code)) ? "done" : "failed" });
      } catch {
        set({ state: "failed" });
      }
      return get().state === "done";
    },
  };
}

export interface ConnectionsState {
  items: readonly ExtensionConnection[];
  /** The one being disconnected. */
  removing: number | null;
  failed: boolean;
}

export interface ExtensionConnections extends Store<ConnectionsState> {
  load: () => Promise<void>;
  disconnect: (id: number) => Promise<void>;
}

/** The browsers whose extension is connected to this account. */
export function createExtensionConnections({
  api,
}: {
  api: Pick<Api, "disconnectExtension" | "extensions">;
}): ExtensionConnections {
  const { get, set, subscribe } = createStore<ConnectionsState>({ items: [], removing: null, failed: false });
  return {
    get,
    subscribe,
    async load() {
      try {
        set({ items: (await api.extensions()).items });
      } catch {
        // A side block: when it cannot load, the settings above it still work.
      }
    },
    async disconnect(id) {
      set({ removing: id, failed: false });
      try {
        await api.disconnectExtension(id);
      } catch (error) {
        // Already gone (the extension disconnected itself) is what was asked for.
        set({ failed: !(isApiError(error) && error.status === 404) });
      }
      set({ removing: null });
      if (!get().failed) set({ items: get().items.filter((item) => item.id !== id) });
    },
  };
}

export interface LookedUpState extends ExtensionHistoryPage {
  loaded: boolean;
  busy: boolean;
  failed: boolean;
}

export interface LookedUp extends Store<LookedUpState> {
  loadMore: () => Promise<void>;
  forget: (id: number) => Promise<void>;
  clear: () => Promise<void>;
}

/** What the extension looked up on other sites. */
export function createLookedUp({
  api,
}: {
  api: Pick<Api, "clearExtensionHistory" | "extensionHistory" | "forgetExtensionWord">;
}): LookedUp {
  const { get, set, subscribe } = createStore<LookedUpState>({
    items: [],
    more: false,
    loaded: false,
    busy: false,
    failed: false,
  });
  async function run(action: () => Promise<void>): Promise<void> {
    set({ busy: true, failed: false });
    try {
      await action();
    } catch {
      set({ failed: true });
    } finally {
      set({ busy: false });
    }
  }
  return {
    get,
    subscribe,
    loadMore: () =>
      run(async () => {
        const page = await api.extensionHistory(get().items.at(-1)?.id);
        set({ items: [...get().items, ...page.items], more: page.more, loaded: true });
      }),
    forget: (id) =>
      run(async () => {
        await api.forgetExtensionWord(id);
        set({ items: get().items.filter((item) => item.id !== id) });
      }),
    clear: () =>
      run(async () => {
        await api.clearExtensionHistory();
        set({ items: [], more: false });
      }),
  };
}

export interface LookupCardState {
  sections: LookupSections["sections"];
  /** Those the learner's plan does not have. */
  locked: readonly string[];
  /** The section moved last. */
  moved: string | null;
  busy: boolean;
  saved: boolean;
  /** Save floats from the first change on: before it there is nothing to save. */
  touched: boolean;
  failed: boolean;
}

export interface LookupCard extends Store<LookupCardState> {
  load: () => Promise<void>;
  move: (id: string, by: number) => void;
  choose: (id: string, mode: LookupSectionMode) => void;
  save: () => Promise<void>;
  nameOf: (id: string) => string;
  /** Where the moved section stands now, for whoever does not see it. */
  movedText: () => string;
}

/** What the extension's card shows, and in which order. */
export function createLookupCard({
  api,
  language,
}: {
  api: Pick<Api, "lookupSections" | "saveLookupSections">;
  language: Pick<Language, "t">;
}): LookupCard {
  const { t } = language;
  const { get, set, subscribe } = createStore<LookupCardState>({
    sections: [],
    locked: [],
    moved: null,
    busy: false,
    saved: false,
    touched: false,
    failed: false,
  });
  const nameOf = (id: string) => t(`web.lookup.section.${id}`);
  const edit = (change: Partial<LookupCardState>) => set({ ...change, touched: true, saved: false });

  return {
    get,
    subscribe,
    nameOf,
    async load() {
      try {
        set(await api.lookupSections());
      } catch {
        set({ failed: true });
      }
    },
    move(id, by) {
      const { sections } = get();
      const index = sections.findIndex((section) => section.id === id);
      const others = sections.filter((section) => section.id !== id);
      edit({
        sections: [...others.slice(0, index + by), ...sections.slice(index, index + 1), ...others.slice(index + by)],
        moved: id,
      });
    },
    choose: (id, mode) =>
      edit({ sections: get().sections.map((section) => (section.id === id ? { ...section, mode } : section)) }),
    async save() {
      set({ busy: true, saved: false, failed: false });
      try {
        set({ ...(await api.saveLookupSections(get().sections)), saved: true });
      } catch {
        set({ failed: true });
      } finally {
        set({ busy: false });
      }
    },
    movedText() {
      const { moved, sections } = get();
      if (moved === null) return "";
      const position = sections.findIndex((section) => section.id === moved) + 1;
      return t("web.lookup.position", { name: nameOf(moved), position, total: sections.length });
    },
  };
}
