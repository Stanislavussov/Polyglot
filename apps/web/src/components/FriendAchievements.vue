<template>
  <!-- What a friend did lately: one period at a time, so it stays three figures. -->
  <div>
    <h3 :id="id" class="text-xl font-bold">{{ t("web.friends.lately") }}</h3>
    <div role="group" :aria-labelledby="id" class="mt-3 flex flex-wrap gap-2">
      <ToggleChip v-for="name in PERIODS" :key="name" class="!px-3" :pressed="period === name" @click="period = name">{{ t(`web.friends.period.${name}`) }}</ToggleChip>
    </div>
    <div class="mt-4" aria-live="polite"><StatList :stats="stats" /></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { t } from "../lib/i18n";
import type { AchievementPeriod, Achievements } from "../lib/types";
import StatList from "./StatList.vue";
import ToggleChip from "./ToggleChip.vue";

const PERIODS = ["day", "week", "month"] as const;

const props = defineProps<{ achievements: Record<AchievementPeriod, Achievements> }>();
const id = useId();
// Not the day: in the morning it is empty for everybody, and three zeros would greet the visitor.
const period = ref<AchievementPeriod>("week");
const stats = computed(() => {
  const { added, reviews, matured } = props.achievements[period.value];
  return [
    { label: t("web.friends.lately.added"), value: added },
    { label: t("web.friends.lately.reviews"), value: reviews },
    { label: t("web.friends.lately.matured"), value: matured },
  ];
});
</script>
