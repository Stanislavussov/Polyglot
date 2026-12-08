<template>
  <!-- A sheet, not a submenu: each meaning is an explanation plus its translations, which a nested popover on a
       phone squeezed and half-covered. The card's own meaning stays on top, marked, so the others read against it. -->
  <BottomSheet :open="open" @close="emit('close')">
    <!-- The word is what the sheet is about; the line under it says what the list holds — not only "other" meanings:
         the card's own is in it too, and so are slang and connotations. -->
    <template #title>
      <span class="block break-words">{{ word }}</span>
      <span class="block text-base font-normal text-ink-muted">{{ t("web.translate.sensesSubtitle") }}</span>
    </template>
    <ul class="space-y-1">
      <li v-for="({ sense, hint }, index) in rows" :key="sense.anchor">
        <component
          :is="index === 0 ? 'div' : 'button'"
          v-bind="index === 0 ? { 'aria-current': 'true' } : { type: 'button', disabled }"
          :class="[
            'flex min-h-11 w-full items-start gap-3 rounded-xl px-4 py-3 text-left',
            index === 0
              ? 'bg-primary-soft'
              : 'transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60',
          ]"
          @click="index > 0 && emit('pick', sense.anchor)"
        >
          <span class="min-w-0 flex-1">
            <!-- A dictionary's usage label: the kind of use in brackets, set off from the hint in italic grey. -->
            <!-- The explanation, in the learner's own language: no flag, it is not one of the translations. -->
            <span class="block text-base">
              <span class="font-semibold">{{ hint.text }}</span>
              <span v-if="hint.note" class="italic text-ink-muted"> ({{ hint.note }})</span>
            </span>
            <span class="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-base text-ink-muted">
              <span v-for="lang in others" :key="lang" class="inline-flex items-start gap-2"><LangFlag class="!size-6 shrink-0" :code="lang" />{{ sense.labels[lang] }}</span>
            </span>
          </span>
          <Check v-if="index === 0" class="mt-0.5 size-5 shrink-0 text-primary-soft-fg" aria-hidden="true" />
        </component>
      </li>
    </ul>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { splitUsageNote } from "../lib/sense-label";
import type { TranslateSenses } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ open: boolean; word: string; senses: TranslateSenses | null | undefined; disabled?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string]; close: [] }>();
// The server lists the card's own meaning first.
// The first language explains each meaning; the rest translate it.
const explainedIn = computed(() => props.senses?.langs[0] ?? "");
const others = computed(() => props.senses?.langs.slice(1) ?? []);
const rows = computed(() =>
  (props.senses?.items ?? []).map((sense) => ({ sense, hint: splitUsageNote(sense.labels[explainedIn.value] ?? "") })),
);
</script>
