<template>
  <div class="space-y-5">
    <!-- The line holds room for the whole sentence from the start: nothing under it moves while it fills. -->
    <div class="relative rounded-2xl border border-control-line p-3" role="group" :aria-label="t('web.rules.answer')">
      <div class="invisible flex flex-wrap gap-2" aria-hidden="true"><span v-for="tile in tiles" :key="tile.index" :class="TILE">{{ tile.text }}</span></div>
      <div class="absolute inset-3 flex flex-wrap content-start gap-2" :lang="lang">
        <button v-for="tile in placed" :key="tile.index" type="button" :class="[TILE, { '!border-danger text-danger line-through': wrong?.includes(tile.index) }]" :disabled="disabled" @click="takeBack(tile)">{{ tile.text }}</button>
      </div>
    </div>
    <div class="flex flex-wrap gap-2" role="group" :aria-labelledby="taskId" :lang="lang">
      <button v-for="tile in tiles" :key="tile.index" type="button" :class="TILE" :disabled="disabled || isPlaced(tile)" @click="placed = [...placed, tile]">{{ tile.text }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";

export interface SentenceTile {
  text: string;
  index: number;
}

/** A sentence put together from its words: a tap puts a word on the line, a tap there takes it back. */
defineProps<{
  tiles: readonly SentenceTile[];
  lang: string;
  /** The id of the text that says what to do. */
  taskId: string;
  disabled?: boolean;
  /** Words on the line that do not belong there, by index: struck out until they are taken back. */
  wrong?: readonly number[];
}>();
const placed = defineModel<readonly SentenceTile[]>({ required: true });

const TILE = "filter-chip !text-base";
const isPlaced = (tile: SentenceTile): boolean => placed.value.some(({ index }) => index === tile.index);
function takeBack(tile: SentenceTile): void {
  placed.value = placed.value.filter(({ index }) => index !== tile.index);
}
</script>
