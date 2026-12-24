<template>
  <!-- The monster at the table, always with a mouth: it waits, opens wide for a sweet, chews and grimaces, or sleeps. -->
  <svg viewBox="8 5 48 50" class="block h-full w-auto overflow-visible text-primary" fill="currentColor" aria-hidden="true">
    <ellipse cx="32" cy="52" rx="19" ry="2.2" fill="var(--color-monster-shadow)" opacity="0.25" />
    <g :class="{ shake: mood === 'yuck', breathe: mood === 'sleep' }">
      <MonsterBody :face="mood" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import MonsterBody from "./MonsterBody.vue";

defineProps<{ mood: "smile" | "open" | "yuck" | "sleep" }>();
</script>

<style scoped>
.shake {
  animation: shake 0.35s 2;
}
.breathe {
  transform-origin: 32px 52px;
  animation: breathe 3.5s ease-in-out infinite;
}
@keyframes breathe {
  50% {
    transform: scale(1.03, 0.95);
  }
}
@keyframes shake {
  25% {
    transform: translateX(-2px);
  }
  75% {
    transform: translateX(2px);
  }
}
</style>
