<template>
  <div class="grid gap-2">
    <div v-for="(kinds, at) in game.goods" :key="kinds[0]" class="grid grid-cols-2 gap-2">
      <GameChoice v-for="(kind, n) in kinds" :key="kind" :chosen="marks.includes(at * 2 + n)" :disabled="disabled" @press="emit('press', at * 2 + n)">{{ kind }}</GameChoice>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SceneGame } from "../lib/types";
import GameChoice from "./GameChoice.vue";

defineProps<{ game: Extract<SceneGame, { kind: "stall" }>; marks: number[]; tried: number[]; disabled?: boolean }>();
const emit = defineEmits<{ press: [index: number] }>();
</script>
