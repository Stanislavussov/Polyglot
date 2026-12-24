<template>
  <figure>
    <figcaption>
      <span class="block text-sm font-medium text-gray-900">{{ title }}</span>
      <span v-if="hint" class="block text-xs text-gray-500">{{ hint }}</span>
    </figcaption>
    <p v-if="bars.every((bar) => bar.value === 0)" class="mt-4 text-sm text-gray-500">Nothing recorded in this period.</p>
    <!-- The tables below hold every number of the picture. -->
    <div v-else class="mt-3" :class="{ 'h-48': !ranked }" :style="ranked ? { height: `${bars.length * 28 + 32}px` } : {}">
      <Bar :data="data" :options="options" :aria-label="title" role="img" />
    </div>
  </figure>
</template>

<script setup lang="ts">
import { BarElement, CategoryScale, Chart as ChartJS, type ChartOptions, LinearScale, Tooltip } from "chart.js";
import { computed } from "vue";
import { Bar } from "vue-chartjs";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const props = withDefaults(
  defineProps<{
    title: string;
    hint?: string;
    bars: { label: string; value: number }[];
    show?: (value: number) => string;
    /** Lying bars, for comparing names; standing ones are days. */
    ranked?: boolean;
  }>(),
  { hint: "", show: (value: number) => value.toLocaleString("en-US"), ranked: false },
);

const BAR_COLOR = "#4f46e5";
const GRID_COLOR = "#f3f4f6";

const data = computed(() => ({
  labels: props.bars.map(({ label }) => label),
  datasets: [
    { data: props.bars.map(({ value }) => value), backgroundColor: BAR_COLOR, borderRadius: 4, maxBarThickness: 18 },
  ],
}));

const options = computed<ChartOptions<"bar">>(() => {
  const names = {
    grid: { display: false },
    ticks: props.ranked ? { autoSkip: false } : { maxRotation: 0, autoSkipPadding: 16 },
  };
  const values = {
    beginAtZero: true,
    border: { display: false },
    grid: { color: GRID_COLOR },
    ticks: { maxTicksLimit: 5, callback: (tick: string | number) => props.show(Number(tick)) },
  };
  return {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: props.ranked ? "y" : "x",
    interaction: { mode: "index", axis: props.ranked ? "y" : "x", intersect: false },
    scales: props.ranked ? { x: values, y: names } : { x: names, y: values },
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (item) => props.show(Number(item.raw)) } } },
  };
});
</script>
