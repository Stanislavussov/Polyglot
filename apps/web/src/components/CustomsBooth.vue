<template>
  <!-- The barrier goes up only for a word let in rightly; what happened is always said in words below. -->
  <div class="booth relative h-20 overflow-hidden rounded-2xl bg-hue-yellow-soft" aria-hidden="true">
    <MonsterFigure class="absolute -bottom-3 left-6 h-20" :face="face" />
    <div class="absolute bottom-0 left-[45%] h-14 w-3 rounded-t bg-hue-yellow" />
    <div :class="['arm absolute bottom-10 left-[45%] h-3 w-1/2 rounded-full transition-transform duration-500', { up: open }]" />
  </div>
</template>

<script setup lang="ts">
import type { MonsterFace } from "../lib/monster-art";
import MonsterFigure from "./MonsterFigure.vue";

defineProps<{ face: MonsterFace; open: boolean }>();
</script>

<style scoped>
.arm {
  transform-origin: 0.375rem 50%;
  background: repeating-linear-gradient(90deg, var(--color-hue-red) 0 1.25rem, var(--color-surface) 1.25rem 2.5rem);
}
.up {
  transform: rotate(-60deg);
}
/* A phone on its side has room for the passport or for the picture, not both. */
@media (max-height: 480px) and (orientation: landscape) {
  .booth {
    display: none;
  }
}
</style>
