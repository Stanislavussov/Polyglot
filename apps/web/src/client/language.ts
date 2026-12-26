import type { Texts } from "./ports";
import { createStore, type Store } from "./store";

export type Messages = Readonly<Record<string, string>>;

export interface LanguageState {
  code: string;
  /** False while the page still speaks its fallback English, before the learner's language is known. */
  chosen: boolean;
  messages: Messages;
}

/** The learner's language and the texts in it. */
export interface Language extends Store<LanguageState> {
  t: (key: string, params?: Record<string, string | number>) => string;
  code: () => string;
  /** Resolves once the texts are there. */
  choose: (code: string) => Promise<void>;
}

const FALLBACK = "en";

export function createLanguage({ texts }: { texts: Texts }): Language {
  const { get, set, subscribe } = createStore<LanguageState>({ code: FALLBACK, chosen: false, messages: {} });
  return {
    get,
    subscribe,
    t(key, params = {}) {
      const template = get().messages[key] ?? texts.english[key] ?? key;
      return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
    },
    code: () => get().code,
    async choose(wanted) {
      set({ chosen: true });
      const messages = wanted === FALLBACK ? texts.english : await texts.load(wanted);
      const code = Object.keys(messages).length > 0 ? wanted : FALLBACK;
      set({ messages, code });
      texts.speaks(code);
    },
  };
}
