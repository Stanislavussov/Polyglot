import { onBeforeUnmount, onMounted } from "vue";
import { api } from "./api";
import { refreshMe } from "./me-store";
import { createNewsWatch } from "./news-watch";

const listeners = new Set<() => void>();

const watch = createNewsWatch(
  async () => (await api.friendNews()).stamp,
  async () => {
    // First the numbers on the menu: a page that then marks its words as seen has the last say about them.
    await refreshMe();
    for (const listener of [...listeners]) listener();
  },
);

/** For a mounted component: something between friends has changed, so ask again. */
export function useFriendNews(listener: () => void): void {
  onMounted(() => listeners.add(listener));
  onBeforeUnmount(() => listeners.delete(listener));
}

// A tab nobody looks at asks nothing; coming back to it asks at once.
function follow(): void {
  if (document.visibilityState === "visible") watch.start();
  else watch.stop();
}

/** Begins asking for the signed-in learner; returns how to end it. */
export function followFriendNews(): () => void {
  follow();
  document.addEventListener("visibilitychange", follow);
  return () => {
    document.removeEventListener("visibilitychange", follow);
    watch.stop();
  };
}
