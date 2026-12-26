<template>
  <!-- Where to and how fast. A choice is saved at once. -->
  <div class="space-y-5">
    <GoalLevels v-model:saving="goalSaving" :only="lang" :from="plan.level" />
    <div>
      <p id="path-minutes" class="mb-2 text-sm font-medium">{{ t("web.path.minutes") }}</p>
      <div class="flex flex-wrap gap-2" role="group" aria-labelledby="path-minutes">
        <ToggleChip v-for="pace in plan.arrivals" :key="pace.minutes" :pressed="pace.minutes === plan.minutes" @click="emit('save', { lang, minutes: pace.minutes })">
          {{ t("web.path.minutesOption", { n: pace.minutes }) }}
        </ToggleChip>
      </div>
      <p class="mt-2 text-sm text-ink-muted" aria-live="polite">{{ t("web.path.arrival", { date: arrival }) }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { t } from "../lib/i18n";
import { monthAndYear } from "../lib/long-date";
import type { PathPatch, PathPlan } from "../lib/types";
import GoalLevels from "./GoalLevels.vue";
import ToggleChip from "./ToggleChip.vue";

const props = defineProps<{ lang: string; plan: PathPlan }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: [] }>();

const arrival = computed(() => {
  const pace = props.plan.arrivals.find(({ minutes }) => minutes === props.plan.minutes);
  return pace ? monthAndYear(pace.at) : "";
});

// The goal belongs to the settings: once it is stored there, the date here is out of date.
const goalSaving = ref(false);
watch(goalSaving, (now, before) => {
  if (before && !now) emit("reload");
});
</script>
