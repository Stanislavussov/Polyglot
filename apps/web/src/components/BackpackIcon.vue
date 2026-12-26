<template>
  <svg viewBox="0 -15 48 71" aria-hidden="true">
    <!-- What is inside sticks out of the top, in the colour of the text around. -->
    <g :transform="`translate(0 ${size === 'small' ? 25 : 6})`" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
      <path v-if="inside === 'umbrella'" d="M31 4v-17a3.5 3.5 0 0 1 7 0v2" stroke-width="3" />
      <g v-if="inside === 'book'" transform="rotate(10 32 0)">
        <path d="M25-15h14V6H25z" fill="currentColor" stroke-width="2" />
        <path d="M29-10h6M29-6h6" :style="{ stroke: 'var(--color-surface)' }" stroke-width="2" />
      </g>
      <g v-if="inside === 'headphones'">
        <path d="M13-1v-4a11 11 0 0 1 22 0v4" stroke-width="2.5" />
        <path d="M13-4v5M35-4v5" stroke-width="6" />
      </g>
    </g>
    <!-- A small town one, standing on the same shelf as a large one for the mountains. -->
    <g v-if="size === 'small'">
      <path d="M20 23v-2a4 4 0 0 1 8 0v2" fill="none" :style="{ stroke: tone.dark }" stroke-width="2.5" />
      <path d="M10 36c0-8 6-14 14-14s14 6 14 14v14a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5z" :style="{ fill: tone.body }" />
      <path v-if="detail === 'stripe'" d="M10.2 34h27.6v5H10z" :style="{ fill: tone.light }" />
      <path v-if="detail === 'star'" :d="STAR" transform="translate(24 34) scale(0.8)" :style="{ fill: tone.light }" />
      <path d="M15 43h18v7a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2z" :style="{ fill: tone.dark }" />
    </g>
    <g v-else>
      <path d="M19 6V5a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v1" fill="none" :style="{ stroke: tone.dark }" stroke-width="2.5" />
      <path d="M7 30H5a3 3 0 0 0-3 3v14a3 3 0 0 0 3 3h2zM41 30h2a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3h-2z" :style="{ fill: tone.dark }" />
      <path d="M7 15h34v35a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5z" :style="{ fill: tone.body }" />
      <path v-if="detail === 'stripe'" d="M7 26h34v6H7z" :style="{ fill: tone.light }" />
      <path v-if="detail === 'star'" :d="STAR" transform="translate(24 29.5)" :style="{ fill: tone.light }" />
      <path d="M11 5h26a5 5 0 0 1 5 5v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8a5 5 0 0 1 5-5z" :style="{ fill: tone.dark }" />
      <path d="M13 39h22v9a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2z" :style="{ fill: tone.dark }" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";

const STAR = "M0-7 2-2.3 7-2 3.1 1.2 4.4 6 0 3.3-4.4 6-3.1 1.2-7-2-2-2.3z";
const props = defineProps<{ color: string; size: string; detail: string; inside: string }>();
const COLORS: Record<string, string> = {
  blue: "var(--color-thing-blue)",
  red: "var(--color-thing-red)",
  green: "var(--color-thing-green)",
};
const tone = computed(() => {
  const body = COLORS[props.color] ?? "var(--color-ink-muted)";
  return { body, dark: `color-mix(in srgb, ${body} 72%, black)`, light: `color-mix(in srgb, ${body} 8%, white)` };
});
</script>
