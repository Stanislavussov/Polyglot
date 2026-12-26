import { isApiError } from "../lib/api-error";
import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import { createStore, type Store } from "./store";

const ERRORS: Record<string, string> = {
  invalid_link: "web.learn.videos.recommend.invalid",
  not_fit: "web.learn.videos.recommend.notFit",
  daily_limit: "web.learn.videos.recommend.limit",
};

export interface ChannelTipState {
  link: string;
  busy: boolean;
  /** What became of the last one, in the learner's language. */
  done: string;
  errorKey: string | null;
}

/** A channel the learner recommends to everybody who learns this language. */
export interface ChannelTip extends Store<ChannelTipState> {
  write: (link: string) => void;
  /** Waits for the answer: the channel is read and checked before the others see it. True: it is in the list. */
  send: (lang: string) => Promise<boolean>;
  /** Another language was chosen: what was said is not about it. */
  clear: () => void;
}

export function createChannelTip(ports: {
  learnApi: Pick<LearnApi, "recommendChannel">;
  language: Pick<Language, "t">;
}): ChannelTip {
  const { learnApi, language } = ports;
  const { get, set, subscribe } = createStore<ChannelTipState>({ link: "", busy: false, done: "", errorKey: null });
  const clear = () => set({ done: "", errorKey: null });
  return {
    get,
    subscribe,
    clear,
    write: (link) => set({ link }),
    async send(lang) {
      if (get().busy) return false;
      clear();
      set({ busy: true });
      try {
        const { status, name } = await learnApi.recommendChannel(lang, get().link.trim());
        set({ done: language.t(`web.learn.videos.recommend.${status}`, { name }), link: "" });
        return true;
      } catch (error) {
        const known = isApiError(error) && error.code ? ERRORS[error.code] : undefined;
        set({ errorKey: known ?? "web.learn.videos.recommend.failed" });
        return false;
      } finally {
        set({ busy: false });
      }
    },
  };
}
