<template>
  <div role="group" aria-labelledby="customs-word" class="space-y-3 rounded-2xl bg-surface-muted p-4">
    <div class="space-y-1">
      <LangBadge :code="lang" />
      <h2 id="customs-word" ref="word" tabindex="-1" :lang="lang" class="break-words text-3xl font-semibold outline-none">{{ item.id }}</h2>
    </div>
    <button
      v-for="line in LINES"
      :key="line"
      type="button"
      :disabled="checked"
      :class="['flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border bg-surface px-4 py-2 text-left', isFake(line) ? 'border-danger' : 'border-control-line', { 'state-layer': !checked }]"
      @click="emit('accuse', line)"
    >
      <span class="min-w-0">
        <span class="block text-sm text-ink-muted">{{ t(`web.customs.${line}`) }}</span>
        <span :lang="line === 'example' ? lang : undefined" :class="['block break-words text-base', { 'line-through': isFake(line) }]">{{ shownLine(item, line) }}</span>
      </span>
      <X v-if="isFake(line)" class="size-5 shrink-0 text-danger" aria-hidden="true" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { type CustomsItem, type CustomsLine, shownLine } from "@polyglot/core/word-customs";
import { X } from "lucide-vue-next";
import { ref } from "vue";
import { t } from "../lib/i18n";
import LangBadge from "./LangBadge.vue";

/** `checked`: answered already, so the forged line is shown and nothing can be pressed. */
const props = defineProps<{ item: CustomsItem; lang: string; checked: boolean }>();
const emit = defineEmits<{ accuse: [line: CustomsLine] }>();

const LINES: readonly CustomsLine[] = ["meaning", "example"];
const isFake = (line: CustomsLine): boolean => props.checked && props.item.forged?.line === line;

const word = ref<HTMLElement | null>(null);
defineExpose({ focus: () => word.value?.focus({ preventScroll: true }) });
</script>
