<template>
  <!-- The level to reach, one for each language learned. A choice is saved at once. -->
  <div class="space-y-5">
    <p v-if="!only" class="text-sm text-ink-muted">{{ t("web.level.hint") }}</p>
    <div v-for="code in only ? [only] : (settings?.learningLangs ?? [])" :key="code">
      <label :class="['flex items-center gap-2 text-sm font-medium', only ? 'mb-2' : 'mb-1']" :for="`goal-level-${code}`">
        <template v-if="only">{{ t("web.level.question") }}</template>
        <template v-else><LangFlag :code="code" />{{ languageName(code) }}</template>
      </label>
      <AppSelect
        :id="`goal-level-${code}`"
        :model-value="shown(code)"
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

/** `only`: one language alone, on a page that is about it. `from`: the lowest level still ahead of the learner. */
const props = defineProps<{ only?: string; from?: GoalLevel }>();
const ahead = computed(() => GOAL_LEVELS.slice(props.from ? GOAL_LEVELS.indexOf(props.from) : 0));

/** A goal already passed gives way to the next level, as on the Path itself. */
function shown(code: string): GoalLevel | undefined {
  const level = settings.value?.levels?.[code];
  return props.from && level && !ahead.value.includes(level) ? props.from : level;
}

/** True while a choice is on its way, so a page can hold its "Next". */
const saving = defineModel<boolean>("saving", { default: false });
const failed = ref(false);
const options = computed(() => ahead.value.map((level) => ({ value: level, label: `${level} · ${t(`web.level.${level}`)}` })));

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
