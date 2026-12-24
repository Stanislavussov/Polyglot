<template>
  <!-- Every way to learn, one tap from any page on a phone: games as tiles in a group of their own, the rest as rows, so a long name fits. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.learn.title") }}</template>
    <section v-for="group in groups" :key="group.key" class="mt-5 first:mt-0" :aria-labelledby="`learn-sheet-${group.key}`">
      <h3 :id="`learn-sheet-${group.key}`" class="px-2 text-sm font-semibold text-ink-muted">{{ t(`web.learn.hub.group.${group.key}`) }}</h3>
      <!-- Games are the liveliest: tiles; an odd last one takes the whole row. -->
      <ul v-if="group.key === 'play'" class="mt-2 grid grid-cols-2 gap-3">
        <li v-for="mode in group.modes" :key="mode.page" class="odd:last:col-span-2">
          <a
            :href="mode.href"
            :aria-current="mode.page === page ? 'page' : undefined"
            :class="['state-layer flex h-full flex-col items-center gap-2 rounded-3xl p-4 text-center', HUE_SOFT[mode.hue]]"
            @click="onClick($event, mode)"
          >
            <ShapeIcon :hue="mode.hue" :lobes="mode.lobes" class="size-14"><component :is="mode.icon" class="size-6" /></ShapeIcon>
            <span class="flex max-w-full items-center gap-1 text-base font-semibold text-ink">
              <span class="min-w-0 break-words">{{ t(`web.learn.hub.${mode.page}.title`) }}</span>
              <Check v-if="mode.page === page" class="size-5 shrink-0" aria-hidden="true" />
            </span>
          </a>
        </li>
      </ul>
      <ul v-else class="mt-1">
        <li v-for="mode in group.modes" :key="mode.page">
          <a
            :href="mode.href"
            :aria-current="mode.page === page ? 'page' : undefined"
            class="state-layer flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1 text-base font-semibold"
            @click="onClick($event, mode)"
          >
            <span :class="['grid size-10 shrink-0 place-items-center rounded-full', HUE_SOFT[mode.hue]]">
              <component :is="mode.icon" class="size-5" aria-hidden="true" />
            </span>
            <span class="min-w-0 flex-1">{{ t(`web.learn.hub.${mode.page}.title`) }}</span>
            <PaidBadge v-if="needsPlan(mode.feature)" />
            <Check v-if="mode.page === page" class="size-5 shrink-0 text-primary" aria-hidden="true" />
          </a>
        </li>
      </ul>
    </section>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import { computed } from "vue";
import { HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import { type LearnMode, learnModes } from "../lib/learn-modes";
import type { PageName } from "../lib/types";
import { isPlainClick } from "../lib/navigation";
import { useLearnFeatures } from "../lib/use-learn-features";
import { needsPlan, showPlansFor } from "../lib/paid-features";
import PaidBadge from "./PaidBadge.vue";
import BottomSheet from "./BottomSheet.vue";
import ShapeIcon from "./ShapeIcon.vue";

defineProps<{ open: boolean; page: PageName }>();
const emit = defineEmits<{ close: []; navigate: [page: PageName] }>();

const features = useLearnFeatures();
const groups = computed(() => learnModes(features.value));

function onClick(event: MouseEvent, mode: LearnMode): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("close");
  const locked = needsPlan(mode.feature);
  if (locked) showPlansFor(locked);
  else emit("navigate", mode.page);
}
</script>
