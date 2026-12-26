<template>
  <!-- What the learner did, in words: the week and, once there is one, the month. Neither is announced nor waited for. -->
  <CardFold v-if="plan.advice || plan.month" id="plan-summary" class="py-1" plain :icon="CalendarCheck" :label="t(plan.advice ? 'web.path.summary.week' : 'web.path.summary.month')">
    <div class="max-w-prose break-words text-base">
      <template v-if="plan.advice">
        <p>{{ plan.advice.text }}</p>
        <button v-if="pace" type="button" class="btn-secondary mt-4 max-w-full whitespace-normal text-center" @click="emit('pace', pace)">{{ t("web.path.advice.pace", { n: pace }) }}</button>
        <h3 v-if="plan.month" class="mt-4 font-semibold">{{ t("web.path.summary.month") }}</h3>
      </template>
      <p v-if="plan.month">{{ plan.month }}</p>
    </div>
  </CardFold>
</template>

<script setup lang="ts">
import { CalendarCheck } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import type { PathMinutes, PathPlan } from "../lib/types";
import CardFold from "./CardFold.vue";

const props = defineProps<{ plan: PathPlan }>();
const emit = defineEmits<{ pace: [minutes: PathMinutes] }>();

/** Another time a day that the week speaks for, until the learner has it. */
const pace = computed(() => {
  const offered = props.plan.advice?.minutes;
  return offered && offered !== props.plan.minutes ? offered : null;
});
</script>
