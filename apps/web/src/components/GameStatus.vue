<template>
  <!-- The top row of a game drawn in a stage: the way out, how far it is, what the game counts, sound and pause. -->
  <div class="flex items-center gap-2">
    <button v-if="!noLeave" type="button" class="game-plate btn-icon" :aria-label="t('web.feed.leave')" :title="t('web.feed.leave')" @click="emit('leave')"><X class="size-5" aria-hidden="true" /></button>
    <div class="bar h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-surface" role="img" :aria-label="t('web.run.progress', { done, total })">
      <div class="h-full rounded-full bg-hue-green transition-[width]" :style="{ width: `${(done / total) * 100}%` }" />
    </div>
    <slot />
    <button type="button" role="switch" :aria-checked="soundOn" class="game-plate btn-icon" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="emit('sound', $event)"><component :is="soundOn ? Volume2 : VolumeX" :class="['size-5', { 'text-danger': !soundOn }]" aria-hidden="true" /></button>
    <button type="button" class="game-plate btn-icon" :aria-label="t('web.feed.pause')" :title="t('web.feed.pause')" @click="emit('pause')"><Pause class="size-4" aria-hidden="true" /></button>
  </div>
</template>

<script setup lang="ts">
import { Pause, Volume2, VolumeX, X } from "lucide-vue-next";
import { t } from "../vue/i18n";

defineProps<{ done: number; total: number; soundOn: boolean; noLeave?: boolean }>();
const emit = defineEmits<{ leave: []; pause: []; sound: [event: MouseEvent] }>();
</script>

<style scoped>
/* On a low screen the row shares its line with the question. */
@media (max-height: 480px) and (min-width: 560px) {
  .bar {
    display: none;
  }
}
</style>
