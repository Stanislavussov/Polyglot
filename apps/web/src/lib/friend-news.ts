import { computed, onBeforeUnmount, onMounted } from "vue";
import { api } from "./api";
import { me } from "./me-store";
import { createNewsStream, type StreamHandlers } from "./news-stream";

const listeners = new Set<() => void>();

/** Friend requests, unseen words and reactions, invitations to a dictionary or a climb: all of them wait on the Friends page. */
export const friendNews = computed(
  () =>
    (me.value?.friendRequests ?? 0) +
    (me.value?.newWords ?? 0) +
    (me.value?.newReactions ?? 0) +
    (me.value?.dictionaryInvites ?? 0) +
    (me.value?.climbAsks ?? 0),
);

export function newsLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/** Not through `api`: a connection the learner did not ask for must not send them to the login page in the middle of a game. */
function openStream({ stamp, refused }: StreamHandlers): () => void {
  const source = new EventSource("/api/friends/live");
  source.onmessage = (event: MessageEvent<string>) => stamp(event.data);
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) refused();
  };
  return () => source.close();
}

const stream = createNewsStream(openStream, async () => {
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

// Only a page on the screen is connected: the server writes in Telegram to those who are not (web-api's `friend-reminder.ts`).
function follow(): void {
  if (document.visibilityState === "visible") stream.start();
  else stream.stop();
}

/** Connects the signed-in learner's page; returns how to end it. */
export function followFriendNews(): () => void {
  follow();
  document.addEventListener("visibilitychange", follow);
  return () => {
    document.removeEventListener("visibilitychange", follow);
    stream.stop();
  };
}
