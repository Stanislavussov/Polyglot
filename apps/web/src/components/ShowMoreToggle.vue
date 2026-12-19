<template>
  <button
    ref="button"
    type="button"
    class="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60 [@media(hover:hover)]:enabled:hover:underline"
    :disabled="disabled"
    :aria-expanded="expanded"
    :aria-controls="controls"
    @click="toggle"
  >
    <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
    {{ expanded ? t("web.translate.showLess") : t("web.translate.showMore") }}
  </button>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { ref } from "vue";
import { t } from "../lib/i18n";

// The `.collapse-enter-active` transition in tailwind.css, plus a frame.
const FOLD_MS = 360;

// Hover underlines instead of recolouring: primary-hover is a fill colour, too dark for text on the dark theme, and a
// tap left it stuck on phones, so "Show less" turned dim right after "Show more" was pressed.
// `disabled`: the place is held while the card streams in, before there is anything to show under it.
defineProps<{ controls: string; disabled?: boolean }>();
const expanded = defineModel<boolean>({ required: true });
const button = ref<HTMLButtonElement>();

function toggle(): void {
  const folding = expanded.value;
  expanded.value = !folding;
  if (folding) keepInPlace();
}

// "Show less" folds the part above the button: unheld, the button flew up past the top of the screen and the page
// was left on whatever came after it. Corrected on each resize of the page, after layout and before paint — a
// correction in requestAnimationFrame came a frame late, and the button dipped before it was pulled back.
// Chrome's scroll anchoring is off meanwhile, so it cannot correct the same move a second time.
function keepInPlace(): void {
  const el = button.value;
  if (!el) return;
  const root = document.documentElement;
  const top = el.getBoundingClientRect().top;
  root.style.overflowAnchor = "none";
  const hold = new ResizeObserver(() => {
    const drift = el.getBoundingClientRect().top - top;
    if (drift !== 0) window.scrollBy(0, drift);
  });
  hold.observe(el.parentElement ?? document.body);
  setTimeout(() => {
    hold.disconnect();
    root.style.overflowAnchor = "";
  }, FOLD_MS);
}
</script>
