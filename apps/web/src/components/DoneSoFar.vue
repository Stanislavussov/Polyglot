<template>
  <!-- What was done: three figures, and the rewards for days of study. -->
  <dl v-if="figures" class="grid grid-cols-3 gap-3 sm:gap-4">
    <div v-for="figure in figures" :key="figure.label" class="card flex min-w-0 flex-col !p-4 sm:!p-6">
      <dd class="text-2xl font-bold tracking-tight [overflow-wrap:anywhere]">{{ figure.value }}</dd>
      <dt class="mt-1 hyphens-auto text-sm text-ink-muted [overflow-wrap:anywhere]">{{ figure.label }}</dt>
    </div>
  </dl>
  <div v-else-if="!progressFailed && !off" class="grid grid-cols-3 gap-3 sm:gap-4" role="status" :aria-label="t('web.common.loading')">
    <div v-for="n in 3" :key="n" class="card !p-4 sm:!p-6"><div class="skeleton h-16 rounded-xl" /></div>
  </div>
  <RewardsCard v-if="progress || progressFailed" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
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
