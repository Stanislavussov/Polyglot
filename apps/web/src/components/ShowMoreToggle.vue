<template>
  <button
    type="button"
    class="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-60 [@media(hover:hover)]:enabled:hover:underline"
    :disabled="disabled"
    :aria-expanded="expanded"
    :aria-controls="controls"
    @click="expanded = !expanded"
  >
    <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
    {{ expanded ? t("web.translate.showLess") : t("web.translate.showMore") }}
  </button>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { t } from "../lib/i18n";

// Hover underlines instead of recolouring: primary-hover is a fill colour, too dark for text on the dark theme, and a
// tap left it stuck on phones, so "Show less" turned dim right after "Show more" was pressed.
// `disabled`: the place is held while the card streams in, before there is anything to show under it.
defineProps<{ controls: string; disabled?: boolean }>();
const expanded = defineModel<boolean>({ required: true });
</script>
