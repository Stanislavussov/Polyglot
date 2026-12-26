import type { LearnApi } from "./learn-api";
import { createStore, type Store } from "./store";

export interface TitleTranslationState {
  translation: string | null;
  shown: boolean;
  busy: boolean;
  failed: boolean;
}

/** The title of a video in the learner's own language: asked once, then shown and hidden. */
export interface TitleTranslation extends Store<TitleTranslationState> {
  toggle: () => Promise<void>;
}

export function createTitleTranslation(
  { learnApi }: { learnApi: Pick<LearnApi, "translateVideoTitle"> },
  title: string,
): TitleTranslation {
  const { get, set, subscribe } = createStore<TitleTranslationState>({
    translation: null,
    shown: false,
    busy: false,
    failed: false,
  });
  return {
    get,
    subscribe,
    async toggle() {
      const { busy, shown, translation } = get();
      if (busy) return;
      if (translation) return set({ shown: !shown });
      set({ busy: true, failed: false });
      try {
        const answer = await learnApi.translateVideoTitle(title);
        set({ translation: answer.translation, shown: true });
      } catch {
        set({ failed: true });
      } finally {
        set({ busy: false });
      }
    },
  };
}
