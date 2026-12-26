import { isApiError } from "../lib/api-error";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import type { Settings } from "../lib/types";
import type { Language } from "./language";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";

type Chosen = Pick<Settings, "interfaceLang" | "learningLangs" | "nativeLang">;

export interface LanguagesFormState extends Chosen {
  saving: boolean;
  saved: boolean;
  /** Why it was not saved. */
  failed: string | null;
}

export interface LanguagesForm extends Store<LanguagesFormState> {
  choose: (change: Partial<Chosen>) => void;
  /** The server refuses a native language that is also learned (learning_is_native). */
  learnable: () => Settings["languages"];
  changed: () => boolean;
  save: () => Promise<void>;
  stop: () => void;
}

const REJECTIONS = new Set([
  "unknown_interface_lang",
  "unknown_native_lang",
  "unknown_learning_lang",
  "learning_is_native",
  "no_learning_langs",
  "too_many_learning_langs",
]);

const chosenIn = ({ interfaceLang, nativeLang, learningLangs }: Chosen): Chosen => ({
  interfaceLang,
  nativeLang,
  learningLangs,
});
const same = (a: Chosen, b: Chosen) => JSON.stringify(chosenIn(a)) === JSON.stringify(chosenIn(b));
const sorted = (codes: readonly string[]) => [...codes].sort();

export function createLanguagesForm(ports: {
  settings: Pick<SettingsScreen, "get" | "save" | "subscribe">;
  language: Pick<Language, "t">;
}): LanguagesForm {
  const { settings, language } = ports;
  const { t } = language;
  const stored = () => settings.get().settings;
  // The page may open on the cached settings; when the server's copy differs, an untouched form follows it.
  // A form the learner already changed is left alone: their edit wins until they save.
  let shown = chosenIn(stored() ?? { interfaceLang: "en", nativeLang: "en", learningLangs: [] });
  const { get, set, subscribe } = createStore<LanguagesFormState>({
    ...shown,
    saving: false,
    saved: false,
    failed: null,
  });
  const stop = settings.subscribe(() => {
    const fresh = stored();
    if (!fresh) return;
    if (same(get(), shown)) set(chosenIn(fresh));
    // Just saved (the form already says this) or untouched: either way the form now stands for this copy.
    if (same(get(), fresh)) shown = chosenIn(fresh);
  });

  // The server names why it refused (invalid_settings + reason); say that, not a bare "something went wrong".
  function reasonOf(error: unknown): string {
    const reason = isApiError(error) && error.code === "invalid_settings" ? error.body.reason : undefined;
    return reason && REJECTIONS.has(reason)
      ? t(`web.settings.invalid.${reason}`, { max: MAX_LEARNING_LANGS })
      : t("web.common.error");
  }

  return {
    get,
    subscribe,
    stop,
    choose(change) {
      const { nativeLang, learningLangs } = { ...get(), ...change };
      set({ ...change, learningLangs: learningLangs.filter((code) => code !== nativeLang) });
    },
    learnable: () => (stored()?.languages ?? []).filter(({ code }) => code !== get().nativeLang),
    changed() {
      const [now, form] = [stored(), get()];
      const inOrder = (chosen: Chosen) => ({ ...chosen, learningLangs: sorted(chosen.learningLangs) });
      return now !== null && !same(inOrder(now), inOrder(form));
    },
    async save() {
      set({ saving: true, saved: false, failed: null });
      try {
        await settings.save(chosenIn(get()));
        set({ saved: true });
      } catch (error) {
        set({ failed: reasonOf(error) });
      } finally {
        set({ saving: false });
      }
    },
  };
}
