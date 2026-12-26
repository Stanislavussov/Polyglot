<template>
  <!-- Where to and how fast; on a short route only how fast. A choice is saved at once. -->
  <div class="space-y-5">
    <GoalLevels v-if="!plan.short" v-model:saving="goalSaving" :only="lang" :from="plan.level" />
    <div>
      <p id="path-minutes" class="mb-2 text-sm font-medium">{{ t("web.path.minutes") }}</p>
      <div class="flex flex-wrap gap-2" role="group" aria-labelledby="path-minutes">
        <ToggleChip v-for="pace in plan.arrivals" :key="pace.minutes" :pressed="pace.minutes === plan.minutes" @click="emit('save', { lang, minutes: pace.minutes })">
          {{ t("web.path.minutesOption", { n: pace.minutes }) }}
        </ToggleChip>
      </div>
      <div class="mt-3" aria-live="polite">
        <p v-if="!plan.short" class="text-sm text-ink-muted">{{ t("web.path.arrival", { date: arrival }) }}</p>
        <!-- What the choice changes, right under it: the day itself may be a screen away. -->
        <p class="mt-3 text-sm font-medium">{{ t("web.path.today") }}</p>
        <ul class="mt-1 space-y-1">
          <li v-for="task in plan.tasks" :key="task.id" class="flex items-start gap-2 text-base">
            <ListMark :icon="TASK_ICON[task.id]" :done="task.done" />
            <span class="min-w-0"><span :class="task.done && 'text-ink-muted line-through'">{{ t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) }}</span><span v-if="task.done" class="sr-only"> – {{ t("web.path.done") }}</span></span>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { lang as spoken, t } from "../vue/i18n";
import { TASK_ICON } from "../vue/path-icons";
import { monthAndYear } from "../lib/format";
import type { PathPatch, PathPlan } from "../lib/types";
import GoalLevels from "./GoalLevels.vue";
import ListMark from "./ListMark.vue";
import ToggleChip from "./ToggleChip.vue";

const props = defineProps<{ lang: string; plan: PathPlan }>();
const emit = defineEmits<{ save: [patch: PathPatch]; reload: [] }>();

const arrival = computed(() => {
  const pace = props.plan.arrivals.find(({ minutes }) => minutes === props.plan.minutes);
  return pace ? monthAndYear(pace.at, spoken.value) : "";
});

// The goal belongs to the settings: once it is stored there, the date here is out of date.
const goalSaving = ref(false);
watch(goalSaving, (now, before) => {
  if (before && !now) emit("reload");
});
</script>
