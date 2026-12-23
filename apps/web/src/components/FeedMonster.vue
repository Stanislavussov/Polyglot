<template>
  <!-- The app's monster with a mouth, which it needs only here: it waits, opens wide for a sweet, chews and grimaces. -->
  <svg viewBox="8 5 48 50" class="block h-full w-auto overflow-visible text-primary" fill="currentColor" aria-hidden="true">
    <ellipse cx="32" cy="52" rx="19" ry="2.2" fill="var(--color-monster-shadow)" opacity="0.25" />
    <g :class="{ shake: mood === 'yuck' }">
      <MonsterBody />
      <g v-if="mood === 'open'">
        <ellipse cx="32" cy="45" rx="6.5" ry="4.6" fill="var(--color-monster-pupil)" />
        <path d="M27.8 41.6l1.4 2.4 1.4-2.8zM33.4 41.2l1.4 2.8 1.4-2.4z" fill="var(--color-monster-eye)" />
      </g>
      <g v-else fill="none" stroke="var(--color-monster-pupil)" stroke-width="1.8" stroke-linecap="round">
        <path v-if="mood === 'yuck'" d="M26 46q2-3 4 0t4 0 4 0" />
        <path v-else d="M26.5 43.5q5.500 4.500 11 0" />
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
import MonsterBody from "./MonsterBody.vue";

defineProps<{ mood: "smile" | "open" | "yuck" }>();
</script>

<style scoped>
.shake {
  animation: shake 0.35s 2;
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
