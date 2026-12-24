<template>
  <div>
    <SegmentedControl v-model="by" label="Order" :options="ORDERS" />
    <div class="mt-6 hidden grid-cols-[11rem_1fr_1fr] gap-6 text-xs font-medium text-gray-600 sm:grid" aria-hidden="true">
      <span>Feature</span><span>People who used it</span><span>AI cost</span>
    </div>
    <ul class="mt-2 divide-y divide-gray-100">
      <li
        v-for="{ row, peopleBar, costBar, costShare } in compared.shown"
        :key="row.key"
        class="grid grid-cols-2 gap-x-4 gap-y-2 py-3 sm:grid-cols-[11rem_1fr_1fr] sm:gap-x-6"
        :class="{ 'bg-indigo-50': row.key === selected }"
      >
        <button
          type="button"
          :aria-expanded="row.key === selected"
          class="col-span-2 self-start rounded text-left text-sm font-medium text-indigo-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 sm:col-span-1"
          @click="emit('select', row.key)"
        >
          {{ featureName(row.key) }}
        </button>
        <div>
          <p class="text-sm text-gray-900">
            <span class="font-semibold">{{ whole(row.users) }}</span> {{ row.users === 1 ? "person" : "people" }}
          </p>
          <div class="mt-1 h-2.5 rounded bg-gray-100" aria-hidden="true">
            <div class="h-full rounded" :style="{ width: `${peopleBar * 100}%`, backgroundColor: USE_COLOR }" />
          </div>
          <p class="mt-1 text-xs text-gray-600">{{ whole(row.uses) }} {{ row.uses === 1 ? "use" : "uses" }}</p>
        </div>
        <div>
          <p class="text-sm text-gray-900">
            <span class="font-semibold">{{ costText(row) }}</span>
            <template v-if="row.costUsd > 0 && costShare !== null"> · {{ percent(costShare) }}</template>
          </p>
          <div class="mt-1 h-2.5 rounded bg-gray-100" aria-hidden="true">
            <div class="h-full rounded" :style="{ width: `${costBar * 100}%`, backgroundColor: COST_COLOR }" />
          </div>
          <p v-if="row.costUsd > 0 && row.uses > 0" class="mt-1 text-xs text-gray-600">
            {{ money((row.costUsd / row.uses) * 1000) }} per 1,000 uses
          </p>
        </div>
      </li>
    </ul>
    <p v-if="compared.untouched.length > 0" class="mt-4 max-w-3xl text-sm text-gray-600">
      <span class="font-medium text-gray-900">Nobody used in this period:</span> {{ compared.untouched.join(", ") }}.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { FeatureStatsRow } from "../lib/api";
import { compareFeatures } from "../lib/feature-summary";
import { COST_COLOR, featureName, money, percent, USE_COLOR, whole } from "../lib/feature-table";
import SegmentedControl from "./ui/SegmentedControl.vue";

const props = defineProps<{ features: FeatureStatsRow[]; total: FeatureStatsRow; selected: string | null }>();
const emit = defineEmits<{ select: [key: string] }>();

const ORDERS = [
  { value: "people", label: "Most used first" },
  { value: "cost", label: "Most expensive first" },
] as const;
const by = ref<(typeof ORDERS)[number]["value"]>("people");

const compared = computed(() => compareFeatures(props.features, props.total, by.value));

function costText(row: FeatureStatsRow): string {
  if (row.unpricedCalls > 0) return row.costUsd > 0 ? `at least ${money(row.costUsd)}` : "Price not known";
  return row.aiCalls === 0 ? "No AI" : money(row.costUsd);
}
</script>
