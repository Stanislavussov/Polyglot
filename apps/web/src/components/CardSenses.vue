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
          @click="index === 0 ? undefined : emit('pick', sense.anchor)"
        >
          <span class="flex items-center gap-1.5 font-semibold"><LangFlag :code="senses.learningLang" />{{ sense.learning }}</span>
          <span class="flex items-center gap-1.5" :class="index === 0 ? '' : 'text-ink-muted'"><LangFlag :code="senses.nativeLang" />{{ sense.native }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { t } from "../lib/i18n";
import type { TranslateSenses } from "../lib/types";
import LangFlag from "./LangFlag.vue";

defineProps<{ senses: TranslateSenses | null | undefined; disabled?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string] }>();
const labelId = useId();
</script>
