<template>
  <ul class="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
    <li v-for="mode in modes" :key="mode.page">
      <a :href="mode.href" class="state-layer flex h-full flex-col overflow-hidden rounded-3xl bg-surface" @click="onClick($event, mode)">
        <GamePicture v-if="isGame(mode.page)" :game="mode.page" />
        <ActivityPicture v-else :activity="mode.page" />
        <span class="block min-w-0 p-5 sm:p-6">
          <span class="flex items-center gap-2 text-xl font-semibold"><span class="min-w-0">{{ t(`web.learn.hub.${mode.page}.title`) }}</span><PaidBadge v-if="needsPlan(mode.page)" /></span>
          <span class="mt-1 block text-base text-ink-muted">{{ t(`web.learn.hub.${mode.page}.desc`) }}</span>
          <span v-if="notes[mode.page] !== undefined" class="mt-2 block min-h-7 text-base font-semibold">{{ notes[mode.page] }}</span>
        </span>
      </a>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import { isGame, type LearnMode } from "../lib/learn-modes";
import { isPlainClick } from "../lib/navigation";
import { needsPlan, showPlansFor } from "../vue/paid-features";
import ActivityPicture from "./ActivityPicture.vue";
import GamePicture from "./GamePicture.vue";
import PaidBadge from "./PaidBadge.vue";

/** `notes`: one more line on a tile; an empty one keeps its place until it is known. */
const { notes = {} } = defineProps<{ modes: readonly LearnMode[]; notes?: Partial<Record<LearnMode["page"], string>> }>();

function onClick(event: MouseEvent, mode: LearnMode): void {
  const locked = needsPlan(mode.page);
  if (!locked || !isPlainClick(event)) return;
  event.preventDefault();
  showPlansFor(locked);
}
</script>
