<template>
  <ul class="grid grid-cols-4 gap-1">
    <li v-for="(thing, index) in game.things" :key="index">
      <button type="button" class="flex min-h-16 w-full items-end justify-center rounded-xl py-1 transition-opacity duration-300 enabled:hover:bg-surface-muted motion-reduce:transition-none" :class="gone(index) && 'opacity-25 grayscale'" :aria-pressed="gone(index)" :aria-label="game.answers[index]" :disabled="disabled || tried.includes(index)" @click="emit('press', index)">
        <BackpackIcon class="h-18 w-12 shrink-0" v-bind="thing" />
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { SceneGame } from "../lib/types";
import BackpackIcon from "./BackpackIcon.vue";

const props = defineProps<{ game: Extract<SceneGame, { kind: "shelf" }>; marks: number[]; tried: number[]; disabled?: boolean }>();
const emit = defineEmits<{ press: [index: number] }>();
const gone = (index: number) => props.marks.includes(index) || props.tried.includes(index);
</script>
