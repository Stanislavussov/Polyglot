import { isApiError } from "../lib/api-error";
import { MAX_DICTIONARY_NAME, MAX_SHARED_DICTIONARIES } from "../lib/dictionary-limits";
import type { Dictionary } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import { createStore, type Store } from "./store";

export type DictionaryFormMode = "create" | "rename" | "delete";

export interface DictionaryFormState {
  mode: DictionaryFormMode | null;
  name: string;
  icon: string | null;
  busy: boolean;
  /** Already in the learner's language; empty while all is well. */
  error: string;
}

interface NameForm extends Store<DictionaryFormState> {
  setName: (name: string) => void;
  setIcon: (icon: string | null) => void;
}

export interface DictionaryForm extends NameForm {
  open: (mode: DictionaryFormMode, dictionary: Dictionary | null) => void;
  close: () => void;
  save: () => Promise<void>;
  confirmDelete: () => Promise<void>;
}

const CLOSED: DictionaryFormState = { mode: null, name: "", icon: null, busy: false, error: "" };

/** What the server found wrong with a dictionary's name, or else that something went wrong. */
const nameFailure = (error: unknown, { t }: Pick<Language, "t">): string =>
  isApiError(error) && error.code === "invalid_name"
    ? t("web.dictionaries.nameInvalid", { max: MAX_DICTIONARY_NAME })
    : t("web.common.error");

/** Makes, renames and deletes the learner's dictionaries. `onChanged` gets the one to show now, null for the default. */
export function createDictionaryForm(
  {
    api,
    language,
  }: {
    api: Pick<Api, "createDictionary" | "renameDictionary" | "setDictionaryIcon" | "deleteDictionary">;
    language: Pick<Language, "t">;
  },
  onChanged: (selectId: number | null) => void,
): DictionaryForm {
  const { get, set, subscribe } = createStore<DictionaryFormState>(CLOSED);
  let target: Dictionary | null = null;
  const close = (): void => set({ mode: null, error: "" });

  async function stored(): Promise<Dictionary> {
    const { mode, name, icon } = get();
    if (mode !== "rename" || !target) return api.createDictionary(name, icon);
    const named = name.trim() === target.name ? target : await api.renameDictionary(target.id, name);
    return icon === target.icon ? named : api.setDictionaryIcon(target.id, icon);
  }

  return {
    get,
    subscribe,
    open(mode, dictionary) {
      target = dictionary;
      const from = mode === "rename" ? dictionary : null;
      set({ mode, error: "", name: from?.name ?? "", icon: from?.icon ?? null });
    },
    close,
    setName: (name) => set({ name }),
    setIcon: (icon) => set({ icon }),
    async save() {
      if (get().busy) return;
      set({ busy: true, error: "" });
      try {
        const { id } = await stored();
        close();
        onChanged(id);
      } catch (error) {
        set({ error: nameFailure(error, language) });
      } finally {
        set({ busy: false });
      }
    },
    async confirmDelete() {
      if (!target || get().busy) return;
      set({ busy: true });
      try {
        await api.deleteDictionary(target.id);
        close();
        onChanged(null);
      } catch {
        set({ error: language.t("web.common.error") });
      } finally {
        set({ busy: false });
      }
    },
  };
}

export interface SharedDictionaryForm extends NameForm {
  /** Empty again, for another visit. */
  clear: () => void;
  create: (friendId: number) => Promise<void>;
}

/** A new dictionary for the learner and one friend: made and offered in one step. */
export function createSharedDictionaryForm(
  { api, language }: { api: Pick<Api, "createSharedDictionary">; language: Pick<Language, "t"> },
  onCreated: () => void,
): SharedDictionaryForm {
  const { get, set, subscribe } = createStore<DictionaryFormState>(CLOSED);

  function reason(failure: unknown): string {
    const code = isApiError(failure) ? failure.code : null;
    if (code === "too_many") return language.t("web.shared.tooMany", { n: MAX_SHARED_DICTIONARIES });
    if (code === "not_found") return language.t("web.friends.gone");
    return nameFailure(failure, language);
  }

  return {
    get,
    subscribe,
    clear: () => set({ name: "", icon: null, error: "" }),
    setName: (name) => set({ name }),
    setIcon: (icon) => set({ icon }),
    async create(friendId) {
      const { busy, name, icon } = get();
      if (busy || name.trim() === "") return;
      set({ busy: true, error: "" });
      try {
        await api.createSharedDictionary(friendId, name, icon);
        onCreated();
      } catch (failure) {
        set({ error: reason(failure) });
      } finally {
        set({ busy: false });
      }
    },
  };
}
