<template>
  <section>
    <h1 class="page-title">{{ t("web.learn.title") }}</h1>

    <div v-for="group in groups" :key="group.key" class="mt-8">
      <h2 class="text-2xl font-semibold">{{ t(`web.learn.hub.group.${group.key}`) }}</h2>
      <ul class="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
        <li
          v-for="(mode, index) in group.modes"
          :key="mode.page"
          :class="group.modes.length % 2 === 1 && index === group.modes.length - 1 ? 'sm:col-span-2' : ''"
        >
          <a
            :href="mode.href"
            class="state-layer flex h-full overflow-hidden rounded-3xl bg-surface sm:flex-col"
            @click="onClick($event, mode)"
          >
            <!-- Beside the text on a phone, so the whole list stays short; edge to edge above it from sm up, as on the landing. -->
            <span :class="['grid w-28 shrink-0 place-items-center sm:h-36 sm:w-full', HUE_SOFT[mode.hue]]">
              <ShapeIcon :hue="mode.hue" :lobes="mode.lobes" class="size-20 sm:size-24"><component :is="mode.icon" class="size-8 sm:size-9" /></ShapeIcon>
            </span>
            <span class="block min-w-0 self-center p-5 sm:self-auto sm:p-6">
              <span class="flex items-center gap-2 text-xl font-semibold"><span class="min-w-0">{{ t(`web.learn.hub.${mode.page}.title`) }}</span><PaidBadge v-if="needsPlan(mode.feature)" /></span>
              <span class="mt-1 block text-base text-ink-muted">{{ t(`web.learn.hub.${mode.page}.desc`) }}</span>
            </span>
          </a>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { HUE_SOFT } from "../lib/hues";
import { t } from "../lib/i18n";
import { type LearnMode, learnModes } from "../lib/learn-modes";
import { isPlainClick } from "../lib/navigation";
import { needsPlan, showPlansFor } from "../lib/paid-features";
import { useLearnFeatures } from "../lib/use-learn-features";
import PaidBadge from "./PaidBadge.vue";
import ShapeIcon from "./ShapeIcon.vue";

// Each mode wears its own hue so the tiles read apart at a glance; colour never stands alone, the icon and the title always come with it.
const features = useLearnFeatures();
const groups = computed(() => learnModes(features.value));

function onClick(event: MouseEvent, mode: LearnMode): void {
  const locked = needsPlan(mode.feature);
  if (!locked || !isPlainClick(event)) return;
  event.preventDefault();
  showPlansFor(locked);
}
</script>
