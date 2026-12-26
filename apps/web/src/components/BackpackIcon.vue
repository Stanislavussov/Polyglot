<template>
  <svg viewBox="0 0 48 56" aria-hidden="true">
    <!-- A small one stands on the same shelf as a large one. -->
    <g :transform="size === 'small' ? 'translate(24 55) scale(0.68) translate(-24 -55)' : undefined">
      <path d="M18 8V6a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" fill="none" :style="{ stroke: tone.dark }" stroke-width="3" />
      <path d="M6 30h-1a3 3 0 0 0-3 3v13a3 3 0 0 0 3 3h1zM42 30h1a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3h-1z" :style="{ fill: tone.dark }" />
      <path d="M6 24C6 14 13 7 24 7s18 7 18 17v25a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6z" :style="{ fill: tone.body }" />
      <path d="M12 23c0-6 5-10 12-10s12 4 12 10" fill="none" :style="{ stroke: tone.dark }" stroke-width="1.5" />
      <rect x="11" y="31" width="26" height="18" rx="4" :style="{ fill: tone.dark }" />
      <path d="M15 36.5h18" :style="{ stroke: tone.light }" stroke-width="1.5" stroke-linecap="round" />
      <path d="M31 36.5v4" :style="{ stroke: tone.light }" stroke-width="2" stroke-linecap="round" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ color: string; size: string }>();
const COLORS: Record<string, string> = { blue: "var(--color-thing-blue)", red: "var(--color-thing-red)" };
const tone = computed(() => {
  const body = COLORS[props.color] ?? "var(--color-ink-muted)";
  return { body, dark: `color-mix(in srgb, ${body} 72%, black)`, light: `color-mix(in srgb, ${body} 30%, white)` };
});
</script>
