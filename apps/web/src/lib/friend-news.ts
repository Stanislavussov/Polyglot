import { computed } from "vue";
import { api } from "./api";
import { me } from "./me-store";

/** Friend requests, unseen words and dictionary invitations: all of them wait on the Friends page. */
export const friendNews = computed(
  () => (me.value?.friendRequests ?? 0) + (me.value?.newWords ?? 0) + (me.value?.dictionaryInvites ?? 0),
);

export function newsLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}

/** Only the counts: the rest of `me` may hold a change the page is still saving. */
export async function refreshFriendNews(): Promise<void> {
  const fresh = await api.me().catch(() => null);
  if (!fresh || !me.value) return;
  const { friendRequests, newWords, dictionaryInvites } = fresh;
  me.value = { ...me.value, friendRequests, newWords, dictionaryInvites };
}
