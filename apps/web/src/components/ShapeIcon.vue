<template>
  <!-- An icon on Material 3's "cookie" shape, a scalloped disc: the look of the cards on the landing page, which imports it from here. -->
  <span class="relative grid place-items-center" aria-hidden="true">
    <svg viewBox="0 0 100 100" :class="['absolute inset-0 size-full', HUE_ICON[hue]]" fill="currentColor"><path :d="outline" /></svg>
    <span class="relative text-hue-fg"><slot /></span>
  </span>
</template>

<script setup lang="ts">
import { HUE_ICON, type Hue } from "../lib/hues";

const props = defineProps<{ hue: Hue; lobes: number }>();

const STEPS = 180;
const points = Array.from({ length: STEPS }, (_, step) => {
  const angle = (step / STEPS) * Math.PI * 2;
  const radius = 45 + 4 * Math.cos(props.lobes * angle);
  return `${(50 + radius * Math.sin(angle)).toFixed(1)} ${(50 - radius * Math.cos(angle)).toFixed(1)}`;
});
const outline = `M${points.join("L")}Z`;
</script>
