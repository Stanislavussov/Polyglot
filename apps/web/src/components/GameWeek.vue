<template>
  <div class="grid grid-cols-4 gap-2 sm:grid-cols-7">
    <template v-for="(day, index) in game.days" :key="day.short">
      <p v-if="day.plan" class="flex min-h-14 min-w-0 flex-col items-center justify-center rounded-xl text-center text-sm leading-tight text-ink-muted"><b>{{ day.short }}</b>{{ day.plan }}</p>
      <GameChoice v-else class="min-h-14" :chosen="marks.includes(index)" :wrong="tried.includes(index)" :disabled="disabled" :aria-label="game.answers[index]" @press="emit('press', index)">{{ day.short }}</GameChoice>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { SceneGame } from "../lib/types";
import GameChoice from "./GameChoice.vue";

defineProps<{ game: Extract<SceneGame, { kind: "week" }>; marks: number[]; tried: number[]; disabled?: boolean }>();
const emit = defineEmits<{ press: [index: number] }>();
</script>
