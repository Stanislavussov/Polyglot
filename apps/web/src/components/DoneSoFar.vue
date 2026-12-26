<template>
  <!-- What was done: three figures, and the rewards for days of study. -->
  <dl v-if="figures" class="card grid gap-x-6 gap-y-3 sm:grid-cols-3">
    <div v-for="figure in figures" :key="figure.label" class="flex min-w-0 items-baseline justify-between gap-4 sm:flex-col-reverse sm:justify-end sm:gap-1">
      <dt class="min-w-0 text-base text-ink-muted">{{ figure.label }}</dt>
      <dd class="text-2xl font-bold tracking-tight whitespace-nowrap">{{ figure.value }}</dd>
    </div>
  </dl>
  <div v-else-if="!failed && !off" class="card" role="status" :aria-label="t('web.common.loading')"><div class="skeleton h-28 rounded-xl sm:h-16" /></div>
  <RewardsCard v-if="progress || failed" />
</template>

<script setup lang="ts">
import { computed, onMounted } from "vue";
import { createDoneSoFar } from "../client/progress";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import RewardsCard from "./RewardsCard.vue";

const done = useScreen(createDoneSoFar);
const { progress, failed } = fieldsOf(done);
const off = computed(() => progress.value?.enabled === false);
const figures = computed(() => {
  if (!progress.value?.enabled) return null;
  const { known, learning, activeDays } = progress.value;
  return [
    { label: t("web.progress.stage.known"), value: known },
    { label: t("web.progress.stage.learning"), value: learning },
    { label: t("web.progress.stat.active"), value: activeDays },
  ];
});

onMounted(done.load);
</script>
