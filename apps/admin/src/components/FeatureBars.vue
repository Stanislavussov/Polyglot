<template>
  <figure>
    <figcaption>
      <span class="block font-medium text-gray-900">{{ title }}</span>
      <span v-if="hint" class="block text-sm text-gray-500">{{ hint }}</span>
    </figcaption>
    <p v-if="bars.every((bar) => bar.value === 0)" class="mt-4 text-sm text-gray-500">Nothing recorded in this period.</p>
    <!-- "Day by day" below holds every number of the picture. -->
    <div v-else class="mt-3 h-64">
      <Bar :data="data" :options="options" :aria-label="title" role="img" />
    </div>
  </figure>
</template>

<script setup lang="ts">
import { BarElement, CategoryScale, Chart as ChartJS, type ChartOptions, LinearScale, Tooltip } from "chart.js";
import { computed } from "vue";
import { Bar } from "vue-chartjs";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

const props = defineProps<{
  title: string;
  hint: string;
  bars: { label: string; value: number }[];
  color: string;
  show: (value: number) => string;
}>();

const data = computed(() => ({
  labels: props.bars.map(({ label }) => label),
  datasets: [
    {
      data: props.bars.map(({ value }) => value),
      backgroundColor: props.color,
      borderRadius: 4,
      maxBarThickness: 24,
    },
  ],
}));

const options = computed<ChartOptions<"bar">>(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  scales: {
    x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 16 } },
    y: {
      beginAtZero: true,
      border: { display: false },
      grid: { color: "#f3f4f6" },
      ticks: { maxTicksLimit: 5, callback: (tick) => props.show(Number(tick)) },
    },
  },
  plugins: { legend: { display: false }, tooltip: { callbacks: { label: (item) => props.show(Number(item.raw)) } } },
}));
</script>
