import { onMounted, onUnmounted, ref } from "vue";
import { skyAt } from "../lib/sky";

/** Looked at again on coming back to the page: it can stay open from morning to night. */
export function useSky() {
  const sky = ref(skyAt(new Date()));
  const look = (): void => {
    if (!document.hidden) sky.value = skyAt(new Date());
  };
  onMounted(() => document.addEventListener("visibilitychange", look));
  onUnmounted(() => document.removeEventListener("visibilitychange", look));
  return sky;
}
