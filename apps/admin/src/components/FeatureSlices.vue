<template>
  <div class="space-y-8">
    <dl class="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
      <div v-for="tile in tiles" :key="tile.label">
        <dt class="text-sm text-gray-500">{{ tile.label }}</dt>
        <dd class="mt-1 text-2xl font-semibold text-gray-900">{{ tile.value }}</dd>
      </div>
    </dl>

    <div class="grid gap-8 lg:grid-cols-2">
      <FeatureBars title="People per day" hint="Different people who used it" :bars="perDay((row) => row.users)" />
      <FeatureBars title="Uses per day" :bars="perDay((row) => row.uses)" />
      <FeatureBars title="Cost per day" :hint="costHint" :bars="perDay((row) => row.costUsd)" :show="money" />
      <FeatureBars title="Tokens per day" hint="Read and written by the models" :bars="perDay(tokens)" />
    </div>

    <slot />

    <details v-for="table in tables" :key="table.title">
      <summary class="cursor-pointer text-sm font-medium text-gray-900">{{ table.summary }}</summary>
      <p v-if="table.rows.length === 0" class="mt-4 text-sm text-gray-500">Nothing recorded in this period.</p>
      <div v-else class="mt-4 overflow-x-auto">
        <FeatureStatsTable
          :title="table.title"
          :columns="table.columns"
          :rows="table.rows"
          :name="table.name"
          :initial-sort="table.sort"
        />
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { FeatureStatsRow, FeatureStatsSlices } from "../lib/api";
import {
  channelName,
  FEATURE_COLUMNS,
  fillDays,
  MODEL_COLUMNS,
  money,
  PERSON_COLUMNS,
  tokens,
} from "../lib/feature-table";
import FeatureBars from "./FeatureBars.vue";
import FeatureStatsTable from "./FeatureStatsTable.vue";

const props = defineProps<{ slices: FeatureStatsSlices; days: number }>();

const costHint = computed(() =>
  props.slices.total.unpricedCalls > 0 ? "Without spoken words: the provider names no price for them" : "",
);

const tiles = computed(() => {
  const { total } = props.slices;
  const whole = (value: number) => value.toLocaleString("en-US");
  return [
    { label: "People", value: whole(total.users) },
    { label: "Uses", value: whole(total.uses) },
    { label: "Cost", value: money(total.costUsd) },
    { label: "Tokens", value: whole(tokens(total)) },
    { label: "AI calls", value: whole(total.aiCalls) },
  ];
});

const filled = computed(() => fillDays(props.slices.byDay, props.days));
const perDay = (value: (row: FeatureStatsRow) => number) =>
  filled.value.map(({ day, row }) => ({ label: day.slice(5), value: row ? value(row) : 0 }));

const tables = computed(() => {
  const { byChannel, byPlan, byModel, byPerson, byDay } = props.slices;
  return [
    { summary: "By place", title: "Place", rows: byChannel, columns: FEATURE_COLUMNS, sort: "uses", name: channelName },
    { summary: "By plan", title: "Plan", rows: byPlan, columns: FEATURE_COLUMNS, sort: "uses" },
    { summary: "By model", title: "Model", rows: byModel, columns: MODEL_COLUMNS, sort: "tokens" },
    { summary: "Most active people", title: "Person", rows: byPerson, columns: PERSON_COLUMNS, sort: "uses" },
    { summary: "Day by day", title: "Day", rows: byDay, columns: FEATURE_COLUMNS, sort: "uses" },
  ];
});
</script>
