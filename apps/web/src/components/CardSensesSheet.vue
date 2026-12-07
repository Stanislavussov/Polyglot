<template>
  <!-- A sheet, not a submenu: each meaning is two lines in every card language, which a nested popover on a phone
       squeezed and half-covered. The card's own meaning stays on top, marked, so the others read against it. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ word }} · {{ t("web.translate.otherSenses") }}</template>
    <ul v-if="senses" class="space-y-1">
      <li v-for="(sense, index) in senses.items" :key="sense.anchor">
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
            <!-- Flags sit by the first line: a long label wraps, and a centred flag then floats between lines. -->
            <span class="flex items-start gap-1.5 text-base font-semibold"><LangFlag class="mt-1" :code="source" />{{ sense.labels[source] }}</span>
            <span class="mt-0.5 flex flex-wrap gap-x-4 text-ink-muted">
              <span v-for="lang in others" :key="lang" class="inline-flex items-start gap-1.5"><LangFlag class="mt-1" :code="lang" />{{ sense.labels[lang] }}</span>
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
import type { TranslateSenses } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";

const props = defineProps<{ open: boolean; word: string; senses: TranslateSenses | null | undefined; disabled?: boolean }>();
const emit = defineEmits<{ pick: [anchor: string]; close: [] }>();
// The server lists the card's own meaning first.
const source = computed(() => props.senses?.langs[0] ?? "");
const others = computed(() => props.senses?.langs.slice(1) ?? []);
</script>
