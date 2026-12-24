<template>
  <SettingsRow v-if="settings?.learningLangs.length" :icon="Target" :title="t('web.level.title')" :value="current">
    <GoalLevels />
  </SettingsRow>
</template>

<script setup lang="ts">
import { Target } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import GoalLevels from "./GoalLevels.vue";
import SettingsRow from "./SettingsRow.vue";

const current = computed(() => {
  const { learningLangs = [], levels = {} } = settings.value ?? {};
  const only = learningLangs.length === 1;
  return learningLangs
    .flatMap((code) => (levels[code] ? [only ? levels[code] : `${code.toUpperCase()} ${levels[code]}`] : []))
    .join(", ");
});
</script>
