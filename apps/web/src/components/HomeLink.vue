<template>
  <!-- The logo leads to the translator, the app's start page. Not in onboarding: it shows no way out. -->
  <component
    :is="off ? 'span' : 'a'"
    :href="off ? undefined : '/translate/'"
    :aria-label="off ? undefined : `Polyglot Monster. ${t('web.nav.translate')}`"
    class="flex min-h-11 min-w-0 items-center whitespace-nowrap rounded-full font-display text-xl font-extrabold tracking-tight text-sidebar-fg"
    @click="onClick"
  >
    <BrandMark :class="markSize" /> <span class="truncate">Polyglot Monster</span>
  </component>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import { isPlainClick } from "../lib/navigation";
import BrandMark from "./BrandMark.vue";

const props = defineProps<{ markSize: string; off?: boolean }>();
const emit = defineEmits<{ home: [] }>();

function onClick(event: MouseEvent): void {
  if (props.off || !isPlainClick(event)) return;
  event.preventDefault();
  emit("home");
}
</script>
