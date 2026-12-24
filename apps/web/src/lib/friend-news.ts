import { computed, onBeforeUnmount, onMounted } from "vue";
import { api } from "./api";
import { me } from "./me-store";
import { createNewsWatch } from "./news-watch";

/** Friend requests, unseen words and dictionary invitations: all of them wait on the Friends page. */
export const friendNews = computed(
  () => (me.value?.friendRequests ?? 0) + (me.value?.newWords ?? 0) + (me.value?.dictionaryInvites ?? 0),
);

export function newsLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}

const ASK_TIMEOUT_MS = 10_000;
const listeners = new Set<() => void>();

/**
 * Not through `api`: a question the learner did not ask must not send them to the login page in the middle of a game.
 * A refusal (signed out, or an older server that does not know the question) is null, which ends the asking: such a
 * server would look the learner up in the database every time.
 */
async function askForStamp(): Promise<string | null> {
  const response = await fetch("/api/friends/news", {
    credentials: "same-origin",
    // From Wi-Fi to mobile a request can hang for minutes, and the next one waits for it.
    // Safari before 16 has no such timeout and goes without.
    signal: AbortSignal.timeout?.(ASK_TIMEOUT_MS),
  });
  if (response.status >= 400 && response.status < 500 && response.status !== 429) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return ((await response.json()) as { stamp: string }).stamp;
}

const watch = createNewsWatch(askForStamp, async () => {
  // First the numbers on the menu: a page that then marks its words as seen has the last say about them.
  const counts = await api.friendCounts();
  if (me.value) me.value = { ...me.value, ...counts };
  for (const listener of [...listeners]) listener();
});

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
