<template>
  <!-- Each meaning reads in both languages: the studied one on top, the native one under it, so a pick needs no guessing. -->
  <div v-if="senses && senses.items.length > 1" class="stream-in space-y-2">
    <p :id="labelId" class="text-sm text-ink-muted">{{ t("web.translate.senses") }}</p>
    <ul class="flex flex-wrap gap-2" :aria-labelledby="labelId">
      <li v-for="(sense, index) in senses.items" :key="sense.anchor">
        <button
          type="button"
          class="flex min-h-11 flex-col items-start justify-center gap-0.5 rounded-2xl border px-3 py-1.5 text-left text-sm transition-colors"
          :class="index === 0 ? 'border-primary bg-primary-soft text-primary-soft-fg' : 'border-line hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60'"
          :aria-pressed="index === 0"
          :disabled="index === 0 ? undefined : disabled"
          @click="index === 0 ? undefined : choose(sense.anchor)"
        >
          <span class="flex items-center gap-1.5 font-semibold">
            <LangFlag :code="senses.learningLang" />{{ sense.learning }}
            <!-- The plan does not include re-runs: the lock says so before the tap, the hint after it. -->
            <Lock v-if="locked && index !== 0" class="size-3.5 text-ink-muted" :aria-label="t('web.explore.lockedHint')" />
          </span>
          <span class="flex items-center gap-1.5" :class="index === 0 ? '' : 'text-ink-muted'"><LangFlag :code="senses.nativeLang" />{{ sense.native }}</span>
        </button>
      </li>
    </ul>
    <p v-if="hint" role="alert" class="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t("web.explore.lockedHint") }}</p>
  </div>
</template>

<script setup lang="ts">
import { Lock } from "lucide-vue-next";
import { ref, useId, watch } from "vue";
import { t } from "../lib/i18n";
import type { TranslateSenses } from "../lib/types";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ senses: TranslateSenses | null | undefined; disabled?: boolean; locked?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string] }>();
const labelId = useId();
const hint = ref(false);

watch(
  () => props.senses,
  () => {
    hint.value = false;
  },
);

function choose(anchor: string): void {
  if (props.locked) hint.value = true;
  else emit("pick", anchor);
}
</script>
