<template>
  <div class="grid grid-cols-2 gap-2">
    <div v-for="(room, at) in game.rooms" :key="room.name" class="min-w-0 rounded-2xl border border-line p-2">
      <p class="text-center text-sm font-bold">{{ room.name }}</p>
      <div class="mt-1 grid gap-1">
        <GameChoice v-for="(spot, n) in room.spots" :key="spot" :chosen="marks.includes(at * 2 + n)" :wrong="tried.includes(at * 2 + n)" :disabled="disabled" :aria-label="game.answers[at * 2 + n]" @press="emit('press', at * 2 + n)">{{ spot }}</GameChoice>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SceneGame } from "../lib/types";
import GameChoice from "./GameChoice.vue";

defineProps<{ game: Extract<SceneGame, { kind: "flat" }>; marks: number[]; tried: number[]; disabled?: boolean }>();
const emit = defineEmits<{ press: [index: number] }>();
</script>
