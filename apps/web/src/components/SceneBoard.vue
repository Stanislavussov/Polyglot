<template>
  <!-- The riddle of a scene: what is found out by asking is acted on here. -->
  <div>
    <p :id="howId" class="text-base">{{ game.how }}</p>
    <component :is="BOARDS[game.kind]" class="mt-3" :game="game" :marks="marks" :tried="tried" :disabled="disabled" role="group" :aria-describedby="howId" @press="emit('press', $event)" />
    <button v-if="answer !== null && !disabled" type="button" class="btn-secondary mt-3 w-full" @click="emit('give', answer)">{{ game.give }}</button>
  </div>
</template>

<script setup lang="ts">
import { type Component, computed, useId } from "vue";
import { answerOf } from "../lib/scene-game";
import type { SceneGame } from "../lib/types";
import GameFlat from "./GameFlat.vue";
import GameMap from "./GameMap.vue";
import GameShelf from "./GameShelf.vue";
import GameStall from "./GameStall.vue";
import GameWeek from "./GameWeek.vue";

const BOARDS: Record<SceneGame["kind"], Component> = { shelf: GameShelf, map: GameMap, flat: GameFlat, week: GameWeek, stall: GameStall };

/** `tried`: answers already found wrong. */
const props = withDefaults(defineProps<{ game: SceneGame; marks?: number[]; tried?: number[]; disabled?: boolean }>(), { marks: () => [], tried: () => [] });
const emit = defineEmits<{ press: [index: number]; give: [answer: number] }>();
const howId = useId();
const answer = computed(() => answerOf(props.game, props.marks, props.tried));
</script>
