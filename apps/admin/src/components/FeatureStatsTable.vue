<template>
  <!-- On a phone the columns' headings, which sort the table, are not there. -->
  <SelectField :id="sortId" v-model="phoneSort" label="Largest first by" :options="sortOptions" class="mb-3 lg:hidden" />
  <table class="phone-cards phone-numbers phone-flush w-full text-sm">
    <thead>
      <tr class="border-b border-gray-200 text-xs text-gray-500">
        <th scope="col" class="pb-2 pr-4 text-left font-medium">{{ title }}</th>
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          class="pb-2 pr-4 text-right font-medium last:pr-0"
          :aria-sort="sortKey === column.key ? (descending ? 'descending' : 'ascending') : undefined"
        >
          <button
            type="button"
            :title="column.about"
            class="whitespace-nowrap rounded hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            :class="{ 'text-gray-900': sortKey === column.key }"
            @click="sortBy(column.key)"
          >
            {{ column.label }}<span v-if="sortKey === column.key" aria-hidden="true"> {{ descending ? "↓" : "↑" }}</span>
          </button>
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in sorted"
        :key="row.key"
        class="border-b border-gray-100 last:border-0"
      >
        <th scope="row" data-card="title" class="min-w-32 py-2 pr-4 text-left font-medium text-gray-900 [overflow-wrap:anywhere]">
          {{ name(row.key) }}
        </th>
        <td
          v-for="column in columns"
          :key="column.key"
          :data-label="column.label"
          class="whitespace-nowrap py-2 pr-4 text-right tabular-nums text-gray-700 last:pr-0"
        >
          {{ column.text(row) }}
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import type { FeatureStatsRow } from "../lib/api";
import { type FeatureColumn, sortRows } from "../lib/feature-table";
import SelectField from "./ui/SelectField.vue";

const props = withDefaults(
  defineProps<{
    title: string;
    columns: FeatureColumn[];
    rows: FeatureStatsRow[];
    initialSort: string;
    name?: (key: string) => string;
  }>(),
  { name: (key: string) => key },
);

const sortKey = ref(props.initialSort);
const descending = ref(true);

const sorted = computed(() => {
  const by = props.columns.find((column) => column.key === sortKey.value);
  return by ? sortRows(props.rows, by, descending.value) : props.rows;
});

const sortId = useId();
const sortOptions = computed(() => props.columns.map(({ key, label }) => ({ value: key, label })));
const phoneSort = computed({
  get: () => sortKey.value,
  set: (key: string) => {
    sortKey.value = key;
    descending.value = true;
  },
});

function sortBy(key: string): void {
  descending.value = sortKey.value === key ? !descending.value : true;
  sortKey.value = key;
}
</script>
