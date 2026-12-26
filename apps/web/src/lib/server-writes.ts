import { onBeforeUnmount, onMounted, type Ref, ref, watch } from "vue";

const SETTLE_MS = 300;

/** Goes up each time the server has taken a change made on this page: a word saved, a card graded. */
const writes = ref(0);

export function noteWrite(method: string, path: string): void {
  // The Path shows its own changes itself; a word saved from a scene is a word like any other.
  if (method !== "GET" && (path === "/path/words" || !path.startsWith("/path"))) writes.value++;
}

/**
 * Reads anew what other changes add up to: after a save that lands late, on the way back to a page the browser kept as it
 * was, and when the app is opened again. True from a change until it has been read.
 */
export function refreshAfterWrites(refresh: () => unknown): Readonly<Ref<boolean>> {
  const behind = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(writes, (turn) => {
    behind.value = true;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await refresh();
      if (turn === writes.value) behind.value = false;
    }, SETTLE_MS);
  });
  const onPageShow = (event: PageTransitionEvent): void => {
    if (event.persisted) refresh();
  };
  const onVisible = (): void => {
    if (document.visibilityState === "visible") refresh();
  };
  onMounted(() => {
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisible);
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    window.removeEventListener("pageshow", onPageShow);
    document.removeEventListener("visibilitychange", onVisible);
  });
  return behind;
}
