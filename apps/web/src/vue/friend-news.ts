import { computed } from "vue";
import { client } from "./client";

export const friendNews = computed(client.friendNews.count);

export function newsLabel(count: number): string {
  return count > 99 ? "99+" : String(count);
}
