<template>
  <!-- The logo leads to the translator, the app's start page. Not in onboarding: it shows no way out. -->
  <component
    :is="off ? 'span' : 'a'"
    :href="off ? undefined : '/translate/'"
    :aria-label="off ? undefined : `Polyglot Monster. ${t('web.nav.translate')}`"
    :class="['flex min-h-11 min-w-0 items-center rounded-full font-display font-extrabold tracking-tight text-sidebar-fg', stacked ? 'text-base leading-5' : 'whitespace-nowrap text-xl']"
    @click="onClick"
  >
    <BrandMark :class="markSize" /> <span :class="stacked && 'w-min'">Polyglot Monster</span>
  </component>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { isPlainClick } from "../lib/navigation";
import BrandMark from "./BrandMark.vue";

const props = defineProps<{
  markSize: string;
  off?: boolean;
  /** Beside the button of the side menu one line would be cut: the name takes two. */
  stacked?: boolean;
}>();
const emit = defineEmits<{ home: [] }>();

function onClick(event: MouseEvent): void {
  if (props.off || !isPlainClick(event)) return;
  event.preventDefault();
  emit("home");
}
</script>
