<template>
  <!-- A sheet, not a submenu: each meaning is an explanation plus its translations, which a nested popover on a
       phone squeezed and half-covered. The card's own meaning stays on top, marked, so the others read against it. -->
  <BottomSheet :open="open" @close="emit('close')">
    <!-- The word alone: the list under it speaks for itself. -->
    <template #title>
      <span class="block break-words">{{ word }}</span>
    </template>
    <!-- Each meaning is a card of its own with a radio mark, so the options read as separate choices, not one block. -->
    <ul class="space-y-3">
      <li v-for="({ sense, hint }, index) in rows" :key="sense.anchor">
        <component
          :is="index === 0 ? 'div' : 'button'"
          v-bind="index === 0 ? { 'aria-current': 'true' } : { type: 'button', disabled }"
          :class="[
            'flex min-h-11 w-full items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left',
            index === 0
              ? 'border-primary bg-primary-soft'
              : 'border-line transition-colors hover:border-primary hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60',
          ]"
          @click="index > 0 && emit('pick', sense.anchor)"
        >
          <span
            :class="[
              'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2',
              index === 0 ? 'border-primary bg-primary text-primary-fg' : 'border-line',
            ]"
            aria-hidden="true"
          >
            <Check v-if="index === 0" class="size-4" stroke-width="3" />
          </span>
          <span class="min-w-0 flex-1">
            <!-- The explanation, in the learner's own language: no flag, it is not one of the translations. A
                 dictionary's usage label, the kind of use in brackets, is set off in italic grey. -->
            <span class="block [overflow-wrap:anywhere] text-base">
              <span class="font-semibold">{{ hint.text }}</span>
              <span v-if="hint.note" class="italic text-ink-muted"> ({{ hint.note }})</span>
            </span>
            <span v-if="others.length > 0" class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-base text-ink-muted">
              <span v-for="lang in others" :key="lang" class="inline-flex min-w-0 items-start gap-2"><LangFlag class="!size-6 shrink-0" :code="lang" /><span class="min-w-0 [overflow-wrap:anywhere]">{{ sense.labels[lang] }}</span></span>
            </span>
          </span>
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
