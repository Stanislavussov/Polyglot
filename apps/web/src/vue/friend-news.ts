import { computed, onBeforeUnmount, onMounted } from "vue";
import { client } from "./client";

export const friendNews = computed(client.friendNews.count);
export const followFriendNews = client.friendNews.follow;

export function newsLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/** For a mounted component: something between friends has changed, so ask again. */
export function useFriendNews(listener: () => void): void {
  let end: (() => void) | undefined;
  onMounted(() => {
    end = client.friendNews.subscribe(listener);
  });
  onBeforeUnmount(() => end?.());
}
