<template>
  <div class="space-y-5">
    <fieldset v-for="group in groups" :key="group.key">
      <legend class="mb-2 text-sm font-semibold">{{ t(group.label) }}</legend>
      <!-- Separate chips in an even grid, the chosen one outlined, tinted and ticked: a segmented bar read as tabs, and
           its last option dropped alone onto a second row. The tick says "chosen" without relying on colour. -->
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="option in group.options"
          :key="option.value"
          type="button"
          :aria-pressed="modelValue[group.key] === option.value"
          :class="[
            'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-sm font-medium transition-colors',
            modelValue[group.key] === option.value
              ? 'border-primary bg-primary-soft text-primary-soft-fg'
              : 'border-line text-ink hover:bg-surface-muted',
          ]"
          @click="emit('update', group.key, option.value)"
        >
          <Check v-if="modelValue[group.key] === option.value" class="size-4 shrink-0" aria-hidden="true" />
          <span class="min-w-0 break-words">{{ t(option.label) }}</span>
        </button>
      </div>
    </fieldset>
    <!-- A quiet text button: undoing every choice is the rare step, so it must not compete with the choices. -->
    <div v-if="inlineReset" class="flex justify-end">
      <button type="button" class="filter-reset" :disabled="activeCount === 0" @click="emit('reset')">
        {{ t("web.dictionary.filterReset") }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import { t } from "../lib/i18n";
import type { DictionaryFilterState } from "../lib/types";

type Key = "type" | "difficulty" | "review";

withDefaults(defineProps<{ modelValue: DictionaryFilterState; activeCount: number; inlineReset?: boolean }>(), { inlineReset: true });
const emit = defineEmits<{ update: [key: Key, value: string]; reset: [] }>();

const all = { value: "", label: "web.dictionary.filterAll" };

const groups = [
  {
    key: "type",
    label: "web.dictionary.filterType",
    options: [
      all,
      { value: "word", label: "web.dictionary.typeWord" },
      { value: "phrase", label: "web.dictionary.typePhrase" },
      { value: "sentence", label: "web.dictionary.typeSentence" },
    ],
  },
  {
    key: "difficulty",
    label: "web.dictionary.difficulty",
    options: [
      all,
      { value: "hard", label: "web.dictionary.difficulty.hard" },
      { value: "normal", label: "web.dictionary.difficulty.normal" },
      { value: "easy", label: "web.dictionary.difficulty.easy" },
    ],
  },
  {
    key: "review",
    label: "web.dictionary.filterReview",
    options: [
      all,
      { value: "due", label: "web.dictionary.reviewDue" },
      { value: "new", label: "web.dictionary.reviewNew" },
      { value: "learned", label: "web.dictionary.reviewLearned" },
    ],
  },
] as const satisfies readonly { key: Key; label: string; options: readonly { value: string; label: string }[] }[];
</script>
