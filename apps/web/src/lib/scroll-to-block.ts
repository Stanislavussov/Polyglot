import { nextTick } from "vue";

/** Shows a list from its first row after its page was turned; the block's own `scroll-mt-*` clears the fixed header. */
export async function scrollToBlock(block: () => HTMLElement | null): Promise<void> {
  await nextTick();
  const el = block();
  // Its top is already on screen: nothing to bring back.
  if (!el || el.getBoundingClientRect().top >= 0) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
}
