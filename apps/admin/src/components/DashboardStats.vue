<template>
  <dl class="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-gray-200 bg-gray-200 lg:grid-cols-4">
    <div v-for="stat in shown" :key="stat.label" class="bg-white p-4 sm:p-5">
      <dt class="text-sm text-gray-600">{{ stat.label }}</dt>
      <dd class="mt-1 text-2xl font-semibold tabular-nums text-gray-900">{{ stat.text }}</dd>
    </div>
  </dl>
  <AlertMessage v-if="error" role="alert" class="mt-4">{{ error }}</AlertMessage>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { type Stats, stats } from "../lib/api";
import { whole } from "../lib/feature-table";
import AlertMessage from "./ui/AlertMessage.vue";

const LABELS: readonly [keyof Stats, string][] = [
  ["totalUsers", "People, all time"],
  // Only the bot writes down when a person was last there; the website is not in this number (task 99).
  ["activeToday", "In the bot, last 24 hours"],
  ["translationsToday", "Translations today"],
  ["totalTranslations", "Translations, all time"],
];

const data = ref<Stats | null>(null);
const error = ref("");
// A zero before the answer would read as a number.
const shown = computed(() =>
  LABELS.map(([key, label]) => ({ label, text: data.value ? whole(Number(data.value[key])) : "—" })),
);

onMounted(async () => {
  try {
    data.value = await stats.get();
  } catch {
    error.value = "The numbers did not load";
  }
});
</script>
