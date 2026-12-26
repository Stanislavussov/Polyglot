import type { Language } from "./language";
import type { LearnApi } from "./learn-api";
import { createQueue, type Queue } from "./queue";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";

export interface LikesState {
  /** Given or taken back on this page; they stand before what the server said when the page asked. */
  given: ReadonlyMap<string, boolean>;
}

/** What the learner likes among videos and channels. `id`: YouTube's own; `known`: what the server told. */
export interface Likes extends Store<LikesState> {
  isLiked: (id: string, known: boolean) => boolean;
  /** Shown at once, taken back with a message when it could not be kept. */
  toggle: (id: string, known: boolean) => Promise<void>;
}

export function createLikes(ports: {
  learnApi: Pick<LearnApi, "likeVideo">;
  language: Pick<Language, "t">;
  toasts: Pick<Toasts, "failure">;
}): Likes {
  const { learnApi, language, toasts } = ports;
  const { get, set, subscribe } = createStore<LikesState>({ given: new Map() });
  /** One target's changes go out one after another: a quick like and its undoing must not arrive swapped. */
  const sending = new Map<string, Queue>();
  const isLiked = (id: string, known: boolean) => get().given.get(id) ?? known;
  const give = (id: string, liked: boolean) => set({ given: new Map(get().given).set(id, liked) });

  return {
    get,
    subscribe,
    isLiked,
    toggle(id, known) {
      const before = isLiked(id, known);
      const next = !before;
      give(id, next);
      const queue = sending.get(id) ?? createQueue();
      sending.set(id, queue);
      return queue.add(async () => {
        try {
          await learnApi.likeVideo(id, next);
        } catch {
          if (get().given.get(id) !== next) return;
          give(id, before);
          toasts.failure(language.t("web.learn.videos.like.failed"));
        }
      });
    },
  };
}
