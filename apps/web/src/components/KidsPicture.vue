<template>
  <!-- Always decorative: what is on it is said aloud and named by the button around it. -->
  <svg v-if="item.kind === 'letter'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <text x="16" y="25.500" text-anchor="middle" font-size="27" font-weight="800" class="font-display" fill="currentColor">{{ item.text }}</text>
  </svg>
  <!-- The figure with as many dots under it: a child who does not know the figure can count. -->
  <svg v-else-if="item.kind === 'number'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <text x="16" y="17.500" text-anchor="middle" font-size="20" font-weight="800" class="font-display" fill="currentColor">{{ count }}</text>
    <circle v-for="dot in dots" :key="`${dot.x}-${dot.y}`" :cx="dot.x" :cy="dot.y" r="2.200" fill="var(--color-hue-blue)" />
  </svg>
  <svg v-else-if="item.kind === 'color'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <circle cx="16" cy="16" r="13" :fill="paint" />
  </svg>
  <svg v-else-if="id === 'car'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <path d="M7 15l3-6.500Q10.700 7 12.500 7h7q1.700 0 2.600 1.500L25.500 15q4.500.5 4.500 4v3q0 1-1 1H3q-1 0-1-1v-4q0-2.500 5-3z" :fill="paint" />
    <path d="M10 14.500l2.200-4.700q.3-.8 1.200-.8H15v5.500zM17 9h2q1 0 1.500.8l2.500 4.700h-6z" fill="var(--color-kids-glass)" />
    <circle cx="9" cy="23" r="4" fill="var(--color-candy-ink)" /><circle cx="23" cy="23" r="4" fill="var(--color-candy-ink)" />
    <circle cx="9" cy="23" r="1.600" fill="var(--color-kids-glass)" /><circle cx="23" cy="23" r="1.600" fill="var(--color-kids-glass)" />
  </svg>
  <svg v-else-if="id === 'ball'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <circle cx="16" cy="16" r="13" :fill="paint" />
    <path d="M5 9q11 7 22 0M5 23q11-7 22 0" fill="none" stroke="var(--color-kids-glass)" stroke-width="2.600" />
  </svg>
  <svg v-else-if="id === 'hat'" viewBox="0 0 32 32" class="block size-full" aria-hidden="true">
    <path d="M8 22V12Q8 6 16 6t8 6v10z" :fill="paint" />
    <path d="M8 17h16v4H8z" fill="var(--color-kids-glass)" />
    <rect x="2" y="21" width="28" height="5" rx="2.500" :fill="paint" />
  </svg>
  <img v-else :src="`/kids/pictures/${id}.svg`" alt="" draggable="false" class="block size-full" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { KIDS_NUMBERS, type KidsColor, kidsItem } from "../lib/kids-content";

// `color` paints a thing that comes in any colour (a car, a ball, a hat).
const props = defineProps<{ id: string; color?: KidsColor | null }>();

const OWN_COLOR: Partial<Record<string, KidsColor>> = { car: "blue", ball: "red", hat: "green" };

const item = computed(() => kidsItem(props.id));
const count = computed(() => KIDS_NUMBERS.findIndex((number) => number === item.value.text) + 1);
const ROW = 5;
const dots = computed(() =>
  Array.from({ length: count.value }, (_, at) => {
    const row = Math.floor(at / ROW);
    const inRow = Math.min(ROW, count.value - row * ROW);
    return { x: 16 + ((at % ROW) - (inRow - 1) / 2) * 5.500, y: 23 + row * 5.500 };
  }),
);
const paint = computed(() => {
  const color = item.value.kind === "color" ? item.value.text : (props.color ?? OWN_COLOR[props.id]);
  return `var(--color-kids-${color})`;
});
</script>
