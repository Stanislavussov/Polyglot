<template>
  <div>
    <div role="group" aria-label="What the chart shows" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button
        v-for="measure in MEASURES"
        :key="measure.key"
        type="button"
        :aria-pressed="measure.key === chosen.key"
        class="rounded-lg border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        :class="measure.key === chosen.key ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:bg-gray-50'"
        @click="chosen = measure"
      >
        <span class="block text-sm text-gray-600">{{ measure.label }}</span>
        <span class="mt-1 block text-2xl font-semibold text-gray-900">{{ measure.show(measure.value(slices.total)) }}</span>
        <span v-if="changeOf(measure)" class="mt-1 block text-xs text-gray-600">{{ changeOf(measure) }}</span>
      </button>
    </div>
    <FeatureBars
      class="mt-6"
      :title="`${chosen.label} per day`"
      :hint="hint"
      :bars="bars"
      :color="chosen.color"
      :show="chosen.show"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { FeatureStatsRow, FeatureStatsSlices } from "../lib/api";
import { change } from "../lib/feature-summary";
import { COST_COLOR, dayName, fillDays, money, tokens, USE_COLOR, whole } from "../lib/feature-table";
import FeatureBars from "./FeatureBars.vue";

const props = defineProps<{ slices: FeatureStatsSlices; days: number }>();

interface Measure {
  key: string;
  label: string;
  about: string;
  color: string;
  value: (row: FeatureStatsRow) => number;
  show: (value: number) => string;
}

const PEOPLE: Measure = {
  key: "people",
  label: "People",
  about: "Different people who used something that day.",
  color: USE_COLOR,
  value: (row) => row.users,
  show: whole,
};
const MEASURES: Measure[] = [
  PEOPLE,
  {
    key: "uses",
    label: "Uses",
    about: "How many times something was used.",
    color: USE_COLOR,
    value: (row) => row.uses,
    show: whole,
  },
  {
    key: "cost",
    label: "AI cost",
    about: "What the AI calls of that day cost.",
    color: COST_COLOR,
    value: (row) => row.costUsd,
    show: money,
  },
  {
    key: "tokens",
    label: "AI tokens",
    about: "How much text the AI read and wrote.",
    color: COST_COLOR,
    value: tokens,
    show: whole,
  },
];

const chosen = shallowRef(PEOPLE);

const hint = computed(() => {
  const unpriced = chosen.value.key === "cost" && props.slices.total.unpricedCalls > 0;
  return [chosen.value.about, unpriced && "Without spoken words: their price is not known.", "Today is not over yet."]
    .filter(Boolean)
    .join(" ");
});

const bars = computed(() =>
  fillDays(props.slices.byDay, props.days).map(({ day, row }) => ({
    label: dayName(day),
    value: row ? chosen.value.value(row) : 0,
  })),
);

function changeOf({ value }: Measure): string {
  const { total, previous } = props.slices;
  const text = change(value(total), previous ? value(previous) : undefined);
  return text && `${text} vs the ${props.days} days before`;
}
</script>
