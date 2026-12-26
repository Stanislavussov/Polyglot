import type { Api } from "./api";
import { keep, readKept } from "./kept";
import type { Language } from "./language";
import type { Outbox } from "./outbox";
import type { DeviceStorage } from "./ports";
import { createStore, type Store } from "./store";

interface OwnWordsState {
  /** Null until it is known for the first time. */
  words: {
    waiting: number;
    /** Nothing saved that could be reviewed: the games then bring ready-made words. */
    none: boolean;
  } | null;
}

/** The learner's own words, for the games that play them. */
export interface OwnWords extends Store<OwnWordsState> {
  /** One line about them; empty while nothing is known. */
  line: () => string;
  load: () => Promise<void>;
}

const KEY = "web.games.ownWords";

export function createOwnWords(ports: {
  api: Pick<Api, "reviewNext">;
  language: Pick<Language, "t">;
  outbox: Pick<Outbox, "flush">;
  storage: DeviceStorage;
}): OwnWords {
  const { api, language, outbox, storage } = ports;
  const { get, set, subscribe } = createStore<OwnWordsState>({ words: readKept(storage, KEY) });
  return {
    get,
    subscribe,
    line() {
      const { words } = get();
      if (!words) return "";
      if (words.waiting > 0) return language.t("web.games.own.due", { count: words.waiting });
      return language.t(words.none ? "web.games.own.starter" : "web.games.own.saved");
    },
    async load() {
      // Sent first: the words just played no longer wait.
      await outbox.flush();
      const next = await api.reviewNext([]).catch(() => null);
      if (!next) return;
      const words = { waiting: next.dueCount, none: next.card === null };
      set({ words });
      keep(storage, KEY, words);
    },
  };
}
