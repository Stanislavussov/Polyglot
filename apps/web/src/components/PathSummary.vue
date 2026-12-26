<template>
  <!-- What the learner did, in words: the week and, once there is one, the month. Neither is announced nor waited for. -->
  <article v-if="shown" class="card" aria-labelledby="path-summary">
    <h2 id="path-summary" class="text-xl font-bold">{{ t(shown === "week" ? "web.path.summary.week" : "web.path.summary.month") }}</h2>
    <div v-if="plan.advice && plan.month" class="mt-3 flex flex-wrap gap-2">
      <ToggleChip :pressed="shown === 'week'" @click="chosen = 'week'">{{ t("web.path.summary.weekChip") }}</ToggleChip>
      <ToggleChip :pressed="shown === 'month'" @click="chosen = 'month'">{{ t("web.path.summary.monthChip") }}</ToggleChip>
    </div>
    <div aria-live="polite">
      <p class="mt-3 max-w-prose break-words text-base">{{ shown === "week" ? plan.advice?.text : plan.month }}</p>
      <button v-if="shown === 'week' && pace" type="button" class="btn-secondary mt-4" @click="emit('pace', pace)">
        {{ t("web.path.advice.pace", { n: pace }) }}
      </button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { t } from "../lib/i18n";
import type { PathMinutes, PathPlan } from "../lib/types";
import ToggleChip from "./ToggleChip.vue";

const props = defineProps<{ plan: PathPlan }>();
const emit = defineEmits<{ pace: [minutes: PathMinutes] }>();

const chosen = ref<"week" | "month">("week");
const shown = computed(() => {
  const { advice, month } = props.plan;
  if (advice && month) return chosen.value;
  return advice ? "week" : month ? "month" : null;
});
/** Another time a day that the week speaks for, until the learner has it. */
const pace = computed(() => {
  const offered = props.plan.advice?.minutes;
  return offered && offered !== props.plan.minutes ? offered : null;
});
</script>
