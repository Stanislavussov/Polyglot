<template>
  <!-- Every activity, one tap from any page on a phone. Games are not here: they have their own button beside this one. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.nav.learn") }}</template>
    <section v-for="group in groups" :key="group.key" class="mt-5 first:mt-0" :aria-labelledby="`learn-sheet-${group.key}`">
      <h3 :id="`learn-sheet-${group.key}`" class="px-2 text-sm font-semibold text-ink-muted">{{ t(`web.learn.hub.group.${group.key}`) }}</h3>
      <ul class="mt-1">
        <li v-for="mode in group.modes" :key="mode.page">
          <a
            :href="mode.href"
            :aria-current="mode.page === page ? 'page' : undefined"
            class="state-layer flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1 text-base font-semibold"
            @click="onClick($event, mode)"
          >
            <span :class="['grid size-10 shrink-0 place-items-center rounded-full', HUE_SOFT[mode.hue]]">
              <component :is="MODE_ICON[mode.page]" class="size-5" aria-hidden="true" />
            </span>
            <span class="min-w-0 flex-1">{{ t(`web.learn.hub.${mode.page}.title`) }}</span>
            <PaidBadge v-if="needsPlan(mode.page)" />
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
import { t } from "../vue/i18n";
import { type LearnMode, activityGroups } from "../lib/learn-modes";
import type { PageName } from "../lib/types";
import { isPlainClick } from "../lib/navigation";
import { MODE_ICON } from "../vue/learn-icons";
import { useLearnFeatures } from "../vue/use-learn-features";
import { needsPlan, showPlansFor } from "../vue/paid-features";
import PaidBadge from "./PaidBadge.vue";
import BottomSheet from "./BottomSheet.vue";

defineProps<{ open: boolean; page: PageName }>();
const emit = defineEmits<{ close: []; navigate: [page: PageName] }>();

const features = useLearnFeatures();
const groups = computed(() => activityGroups(features.value));

function onClick(event: MouseEvent, mode: LearnMode): void {
  if (!isPlainClick(event)) return;
  event.preventDefault();
  emit("close");
  const locked = needsPlan(mode.page);
  if (locked) showPlansFor(locked);
  else emit("navigate", mode.page);
}
</script>
