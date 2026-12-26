import { computed, onBeforeUnmount, type Ref } from "vue";
import { client } from "./client";

/** For a component: see `Freshness.keep`. */
export function refreshAfterWrites(refresh: () => unknown): Readonly<Ref<boolean>> {
  const following = client.freshness.keep(refresh);
  onBeforeUnmount(following.stop);
  return computed(() => following.get().behind);
}
