<template>
  <div class="space-y-4">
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
import type { FeatureStatsSlices } from "../lib/api";
import { channelName, dayName, FEATURE_COLUMNS, MODEL_COLUMNS, PERSON_COLUMNS } from "../lib/feature-table";
import FeatureStatsTable from "./FeatureStatsTable.vue";

const props = defineProps<{ slices: FeatureStatsSlices }>();

const tables = computed(() => {
  const { byChannel, byPlan, byModel, byPerson, byDay } = props.slices;
  return [
    { summary: "By place", title: "Place", rows: byChannel, columns: FEATURE_COLUMNS, sort: "uses", name: channelName },
    { summary: "By plan", title: "Plan", rows: byPlan, columns: FEATURE_COLUMNS, sort: "uses" },
    { summary: "By model", title: "Model", rows: byModel, columns: MODEL_COLUMNS, sort: "tokens" },
    { summary: "Most active people", title: "Person", rows: byPerson, columns: PERSON_COLUMNS, sort: "uses" },
    { summary: "Day by day", title: "Day", rows: byDay, columns: FEATURE_COLUMNS, sort: "uses", name: dayName },
  ];
});
</script>
