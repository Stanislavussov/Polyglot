<template>
  <!-- What was done: three figures, and the rewards for days of study. -->
  <dl v-if="figures" class="card grid gap-x-6 gap-y-3 sm:grid-cols-3">
    <div v-for="figure in figures" :key="figure.label" class="flex min-w-0 items-baseline justify-between gap-4 sm:flex-col-reverse sm:justify-end sm:gap-1">
      <dt class="min-w-0 text-base text-ink-muted">{{ figure.label }}</dt>
      <dd class="text-2xl font-bold tracking-tight whitespace-nowrap">{{ figure.value }}</dd>
    </div>
  </dl>
  <div v-else-if="!progressFailed && !off" class="card" role="status" :aria-label="t('web.common.loading')"><div class="skeleton h-28 rounded-xl sm:h-16" /></div>
  <RewardsCard v-if="progress || progressFailed" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import type { Progress } from "../lib/types";
import RewardsCard from "./RewardsCard.vue";

const progress = ref<Progress | null>(null);
/** The figures are an extra: without them the page still says what to do. */
const progressFailed = ref(false);
const off = computed(() => progress.value?.enabled === false);
const figures = computed(() => {
  const done = progress.value;
  if (!done?.enabled) return null;
  return [
    { label: t("web.progress.stage.known"), value: done.known },
    { label: t("web.progress.stage.learning"), value: done.learning },
    { label: t("web.progress.stat.active"), value: done.activeDays },
  ];
});

onMounted(async () => {
  try {
    progress.value = await api.progress();
  } catch {
    progressFailed.value = true;
  }
});
</script>
