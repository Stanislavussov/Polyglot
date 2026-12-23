<template>
  <!-- The browser's own disclosure: the button stays where it is and what it opens appears under it at once. The
       earlier hand-made one glided the card's height open and shut, and the card itself seemed to move. -->
  <details :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary
      class="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-primary aria-disabled:cursor-not-allowed aria-disabled:opacity-60 [@media(hover:hover)]:hover:underline [&::-webkit-details-marker]:hidden"
      :aria-disabled="disabled || undefined"
      @click="disabled && $event.preventDefault()"
    >
      <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
      <span>{{ open ? t("web.translate.showLess") : t("web.translate.showMore") }}</span>
    </summary>
    <slot />
  </details>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { ref } from "vue";
import { t } from "../lib/i18n";

// Hover underlines instead of recolouring: primary-hover is a fill colour, too dark for text on the dark theme, and a
// tap left it stuck on phones, so "Show less" turned dim right after "Show more" was pressed.
// `disabled`: the place is held while the card streams in, before there is anything to show under it.
// `expanded`: starts open, where the point is to see what is inside (the card settings' preview).
const props = defineProps<{ disabled?: boolean; expanded?: boolean }>();
const open = ref(props.expanded);
</script>
