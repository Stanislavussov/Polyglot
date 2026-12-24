<template>
  <!-- The level to reach, one for each language learned. A choice is saved at once. -->
  <div class="space-y-5">
    <p class="text-sm text-ink-muted">{{ t("web.level.hint") }}</p>
    <div v-for="code in settings?.learningLangs ?? []" :key="code">
      <label class="mb-1 flex items-center gap-2 text-sm font-medium" :for="`goal-level-${code}`">
        <LangFlag :code="code" />{{ languageName(code) }}
      </label>
      <AppSelect
        :id="`goal-level-${code}`"
        :model-value="settings?.levels?.[code]"
        :options="options"
        @update:model-value="(level) => save(code, level)"
      />
    </div>
    <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { t } from "../lib/i18n";
import { GOAL_LEVELS } from "../lib/learning-langs";
import { languageName, saveSettings, settings } from "../lib/settings-store";
import type { GoalLevel } from "../lib/types";
import AppSelect from "./AppSelect.vue";
import LangFlag from "./LangFlag.vue";

/** True while a choice is on its way, so a page can hold its "Next". */
const saving = defineModel<boolean>("saving", { default: false });
const failed = ref(false);
const options = computed(() => GOAL_LEVELS.map((level) => ({ value: level, label: `${level} · ${t(`web.level.${level}`)}` })));

async function save(code: string, level: GoalLevel): Promise<void> {
  saving.value = true;
  failed.value = false;
  try {
    await saveSettings({ levels: { [code]: level } });
  } catch {
    failed.value = true;
  } finally {
    saving.value = false;
  }
}
</script>
