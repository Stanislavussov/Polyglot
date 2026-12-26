<template>
  <!-- Seen from above, the learner at the bottom and facing up; the gaps between the houses are the streets. -->
  <div class="rounded-2xl bg-surface-muted p-3">
    <div v-for="street in STREETS" :key="street.first" class="grid grid-cols-[1fr_2.5rem_1fr] gap-y-9" :class="street.first === 0 && 'mt-1'">
      <template v-for="row in street.rows" :key="row[0]">
        <GameChoice v-for="(house, at) in row" :key="house" :class="at === 0 ? 'col-start-1' : 'col-start-3'" :chosen="marks.includes(house)" :wrong="tried.includes(house)" :disabled="disabled" :aria-label="game.answers[house]" @press="emit('press', house)">
          <MapPin v-if="marks.includes(house)" class="size-5" aria-hidden="true" />
          <X v-else-if="tried.includes(house)" class="size-5" aria-hidden="true" />
          <House v-else class="size-5 text-ink-muted" aria-hidden="true" />
        </GameChoice>
      </template>
    </div>
    <p class="mt-1 flex flex-col items-center text-sm font-semibold"><ArrowUp class="size-6 text-primary" aria-hidden="true" />{{ game.start }}</p>
  </div>
</template>

<script setup lang="ts">
import { ArrowUp, House, MapPin, X } from "lucide-vue-next";
import type { SceneGame } from "../lib/types";
import GameChoice from "./GameChoice.vue";

defineProps<{ game: Extract<SceneGame, { kind: "map" }>; marks: number[]; tried: number[]; disabled?: boolean }>();
const emit = defineEmits<{ press: [index: number] }>();
/**
 * Core numbers a house by its street (4), the turn (2) and the side (1). Having turned left one has the upper houses on
 * the right, having turned right on the left.
 */
const STREETS = [4, 0].map((first) => ({ first, rows: [[first + 1, first + 2], [first, first + 3]] }));
</script>
